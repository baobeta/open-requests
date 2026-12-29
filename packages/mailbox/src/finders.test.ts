import { createHash } from 'node:crypto'
import type Anthropic from '@anthropic-ai/sdk'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import { CLAUDE_INSTRUCTIONS_VERSION } from '@open-requests/core/claudePrompt'
import { listStreamEvents, refuseWith, replyWith, startFakeClaude, type FakeClaude } from './fakeClaude.ts'
import { createClaudeFinder, createFinder, createFinderWithin, createFinderWithoutRetries } from './finders.ts'

const { mia, anna } = inventedPeople
const { thread } = makeCase('x', 'direct', 'Visit', [
  { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' },
])
const question = { emailId: 'x-1', quote: 'When is the visit?', status: 'open' }
const claudeQuestion = { ...question, answer: null }

const createFakeAsk = (stopReason: string, text: string) =>
  vi.fn(
    async () =>
      ({
        stop_reason: stopReason,
        content: [
          { type: 'thinking', thinking: '' },
          { type: 'text', text },
        ],
        usage: { input_tokens: 900, output_tokens: 80 },
      }) as unknown as Anthropic.Message,
  )

test('sends the thread to the chosen model and returns its questions', async () => {
  const askClaude = createFakeAsk('end_turn', JSON.stringify({ questions: [claudeQuestion] }))
  const answer = await createClaudeFinder(askClaude, 'some-model', vi.fn())(thread)
  expect(answer).toEqual({ outcome: 'checked', found: [question] })
  expect(askClaude).toHaveBeenCalledWith(expect.objectContaining({ model: 'some-model' }))
})

test('a change to what Claude is sent needs a new CLAUDE_INSTRUCTIONS_VERSION, so that old results are not used', async () => {
  const askClaude = createFakeAsk('end_turn', '{}')
  await createClaudeFinder(askClaude, 'some-model', vi.fn())(thread)
  const fingerprint = createHash('sha256').update(JSON.stringify(askClaude.mock.lastCall)).digest('hex')
  expect({ version: CLAUDE_INSTRUCTIONS_VERSION, fingerprint }).toEqual({
    version: 1,
    fingerprint: '73fe66fb2b2ae0560f65cc8334469b7e882efa59f5ac75a5cf160ff4947a7a68',
  })
})

test('counts the tokens of a reply that was cut off', async () => {
  const reportTokens = vi.fn()
  const askClaude = createFakeAsk('max_tokens', '{"questions": [')
  const answer = await createClaudeFinder(askClaude, 'some-model', reportTokens)(thread)
  expect(answer.outcome).toBe('failed')
  expect(reportTokens).toHaveBeenCalledWith({ input: 900, output: 80 })
})

let claude: FakeClaude
beforeEach(async () => {
  claude = await startFakeClaude()
  for (const [name, value] of Object.entries(claude.environment)) vi.stubEnv(name, value)
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await claude.close()
})

describe('an answer that arrives piece by piece', () => {
  const REPLY = replyWith(JSON.stringify({ questions: [claudeQuestion] }))
  const HALF = listStreamEvents(REPLY).slice(0, 6)
  const check = async (makeFinder = createFinderWithoutRetries) => {
    const reportTokens = vi.fn()
    const checked = makeFinder('claude-invented', reportTokens)(thread)
    return { answer: await checked.catch(() => 'no answer'), reported: reportTokens.mock.calls }
  }

  test('is read like a whole one, with the same numbers of tokens and the same request', async () => {
    claude.behavior.answer = REPLY
    const whole = await check(createFinder)
    const { stream: _isWhole, ...wholeRequest } = claude.readLastRequest()
    const streamed = await check()
    const { stream, ...streamedRequest } = claude.readLastRequest()
    expect(stream).toBe(true)
    expect(streamedRequest).toEqual(wholeRequest)
    expect(streamed).toEqual({
      answer: { outcome: 'checked', found: [question] },
      reported: [[{ input: 900, output: 80 }]],
    })
    expect(streamed).toEqual(whole)
  })

  test.each([
    ['was cut off by its longest length', replyWith('{"questions": [', 'max_tokens')],
    ['is not in the agreed form', replyWith('{"questions": 7}')],
  ])('still tells what it cost when it %s', async (_name, reply) => {
    claude.behavior.answer = reply
    expect(await check()).toEqual({
      answer: expect.objectContaining({ outcome: 'failed', isPaid: true }),
      reported: [[{ input: 900, output: 80 }]],
    })
  })

  test.each(['cut-connection', 'end'] as const)(
    'and stops halfway (%s) is not used, and its first numbers are not taken for the price',
    async (afterwards) => {
      claude.behavior.answer = { events: HALF, afterwards }
      expect(await check()).toEqual({ answer: 'no answer', reported: [] })
    },
  )

  test.each<[string, FakeClaude['behavior']['answer']]>([
    ['never begins', 'silence'],
    ['falls silent halfway', { events: HALF, afterwards: 'silence' }],
  ])('and %s is given up after a short time', async (_name, answer) => {
    claude.behavior.answer = answer
    const makeFinder = createFinderWithin({ longestSilence: 50, longestCall: 60_000 })
    expect(await check(makeFinder)).toEqual({ answer: 'no answer', reported: [] })
  })

  test('and never ends is given up although it still gives signs of life', async () => {
    claude.behavior.answer = { events: HALF, afterwards: 'only-signs-of-life' }
    const makeFinder = createFinderWithin({ longestSilence: 60_000, longestCall: 100 })
    expect(await check(makeFinder)).toEqual({ answer: 'no answer', reported: [] })
  })
})

describe('the patience with Claude', () => {
  const ONE_MINUTE_IN_MILLISECONDS = 60_000
  const THREE_MINUTES_IN_MILLISECONDS = 180_000

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  test.each<[string, FakeClaude['behavior']['answer']]>([
    ['before the first word', 'silence'],
    ['in the middle of an answer', { events: listStreamEvents(replyWith('{}')).slice(0, 3), afterwards: 'silence' }],
  ])('ends after one minute of silence %s, and not earlier', async (_name, answer) => {
    claude.behavior.answer = answer
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const ended = vi.fn()
    const call = createFinderWithoutRetries('claude-invented', vi.fn())(thread).catch(ended)
    await expect.poll(() => claude.askedCount()).toBe(1)
    await new Promise((resolve) => setImmediate(resolve))
    await vi.advanceTimersByTimeAsync(ONE_MINUTE_IN_MILLISECONDS - 1_000)
    expect(ended).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1_000)
    await call
    expect(ended).toHaveBeenCalledTimes(1)
  })

  test('is three minutes for a whole answer', async () => {
    const limit = vi.spyOn(AbortSignal, 'timeout')
    await createFinderWithoutRetries('claude-invented', vi.fn())(thread)
    expect(limit.mock.calls).toEqual([[THREE_MINUTES_IN_MILLISECONDS]])
  })
})

describe('a request that Claude refused for a moment', () => {
  beforeEach(() => {
    claude.behavior.answer = refuseWith(529)
  })

  test('is not sent and paid again behind the back of the limit', async () => {
    await expect(createFinderWithoutRetries('claude-invented', vi.fn())(thread)).rejects.toMatchObject({ status: 529 })
    expect(claude.askedCount()).toBe(1)
  })

  test('is sent again as the library does it when there is no limit to protect', async () => {
    await expect(createFinder('claude-invented', vi.fn())(thread)).rejects.toMatchObject({ status: 529 })
    expect(claude.askedCount()).toBe(3)
  })

  test('is never written to the terminal with the text of the emails, whatever the library is told to log', async () => {
    vi.stubEnv('ANTHROPIC_LOG', 'debug')
    const printed = (['debug', 'info', 'log', 'warn', 'error'] as const).map((name) =>
      vi.spyOn(console, name).mockImplementation(() => {}),
    )
    await expect(createFinderWithoutRetries('claude-invented', vi.fn())(thread)).rejects.toThrow()
    expect(printed.flatMap(({ mock }) => mock.calls)).toEqual([])
    vi.restoreAllMocks()
  })
})

test('finds questions with word rules and prepared answers without a Claude client', async () => {
  expect(await createFinder('rules', vi.fn())(thread)).toEqual({ outcome: 'checked', found: [question] })
  expect(await createFinder('prepared', vi.fn())(thread)).toMatchObject({ outcome: 'failed' })
})

test('refuses a finder it does not know', () => {
  expect(() => createFinder('ruels', vi.fn())).toThrow('Unknown finder: ruels')
})
