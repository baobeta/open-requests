import { createHash } from 'node:crypto'
import type Anthropic from '@anthropic-ai/sdk'
import { expect, test, vi } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import { CLAUDE_INSTRUCTIONS_VERSION } from '@open-requests/core/claudePrompt'
import { createClaudeClient, createClaudeFinder, createFinder } from './finders.ts'

const { mia, anna } = inventedPeople
const { thread } = makeCase('x', 'direct', 'Visit', [
  { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' },
])
const question = { emailId: 'x-1', quote: 'When is the visit?', status: 'open' }
const claudeQuestion = { ...question, answer: null }

const fakeClient = (stopReason: string, text: string) => {
  const create = vi.fn(async () => ({
    stop_reason: stopReason,
    content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text },
    ],
    usage: { input_tokens: 900, output_tokens: 80 },
  }))
  return { create, client: { messages: { create } } as unknown as Pick<Anthropic, 'messages'> }
}

test('sends the thread to the chosen model and returns its questions', async () => {
  const { client, create } = fakeClient('end_turn', JSON.stringify({ questions: [claudeQuestion] }))
  const answer = await createClaudeFinder(client, 'some-model', vi.fn())(thread)
  expect(answer).toEqual({ outcome: 'checked', found: [question] })
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ model: 'some-model' }))
})

test('a change to what Claude is sent needs a new CLAUDE_INSTRUCTIONS_VERSION, so that old results are not used', async () => {
  const { client, create } = fakeClient('end_turn', '{}')
  await createClaudeFinder(client, 'some-model', vi.fn())(thread)
  const fingerprint = createHash('sha256').update(JSON.stringify(create.mock.lastCall)).digest('hex')
  expect({ version: CLAUDE_INSTRUCTIONS_VERSION, fingerprint }).toEqual({
    version: 1,
    fingerprint: '73fe66fb2b2ae0560f65cc8334469b7e882efa59f5ac75a5cf160ff4947a7a68',
  })
})

test('counts the tokens of a reply that was cut off', async () => {
  const reportTokens = vi.fn()
  const { client } = fakeClient('max_tokens', '{"questions": [')
  const answer = await createClaudeFinder(client, 'some-model', reportTokens)(thread)
  expect(answer.outcome).toBe('failed')
  expect(reportTokens).toHaveBeenCalledWith({ input: 900, output: 80 })
})

test('a request that failed is not sent and paid again behind the back of the limit', () => {
  expect(createClaudeClient().maxRetries).toBe(0)
})

test('finds questions with word rules and prepared answers without a Claude client', async () => {
  expect(await createFinder('rules', vi.fn())(thread)).toEqual({ outcome: 'checked', found: [question] })
  expect(await createFinder('prepared', vi.fn())(thread)).toMatchObject({ outcome: 'failed' })
})

test('refuses a finder it does not know', () => {
  expect(() => createFinder('ruels', vi.fn())).toThrow('Unknown finder: ruels')
})
