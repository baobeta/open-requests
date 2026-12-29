import { setTimeout as wait } from 'node:timers/promises'
import type Anthropic from '@anthropic-ai/sdk'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { AI_LIMIT_REACHED, OTHERS_ARE_CHECKED_NOW, type AiFinder } from '@open-requests/core/aiSpending'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import {
  CLAUDE_DID_NOT_ANSWER,
  CLAUDE_NOT_REACHED,
  CONVERSATION_REFUSED,
  CONVERSATION_TOO_LONG,
  SPENDING_LIMIT_AT_ANTHROPIC,
} from '@open-requests/core/claudeCall'
import { LONGEST_CONVERSATION_IN_BYTES } from '@open-requests/core/claudePrompt'
import type { FinderAnswer } from '@open-requests/core/questions'
import type { CostOfCheck, HighestPrice, Spending } from '@open-requests/store/people'
import { checkThreads } from './checkThreads.ts'
import {
  breakOffWith,
  NO_QUESTIONS,
  refuseWith,
  SECRET_WORDS,
  SIGN_OF_LIFE,
  startFakeClaude,
  type FakeClaude,
} from './fakeClaude.ts'
import { createClaudeFinder, createFinderWithin, createFinderWithoutRetries } from './finders.ts'
import { createLimitedFinder } from './limitedFinder.ts'

const { mia, anna } = inventedPeople
const makeThread = (id: string, body = 'When is the visit?') =>
  makeCase(id, 'direct', 'Visit', [{ day: '2026-11-02', from: anna, to: [mia], body }]).thread
const makeThreads = (count: number) => Array.from({ length: count }, (_, index) => makeThread(`thread-${index + 1}`))
const CHECKED: FinderAnswer = { outcome: 'checked', found: [] }
const DISK_IS_FULL = { outcome: 'failed' as const, reason: 'The disk is full' }
const HIGHEST_CENTS = 4
const REAL_CENTS = 1
const REAL_TOKENS = { input: 10, output: 4_000 }
const aiFinder: AiFinder = {
  finder: 'claude-invented',
  price: { inputCentsPerMillion: 0, outputCentsPerMillion: 250, largeRequest: null },
  centsPerPersonAndDay: 10,
  centsPerDay: 100,
}
const TODAY = '2026-11-12'
const TOMORROW = '2026-11-13'

const answerSlowly = async (): Promise<FinderAnswer> => {
  await wait(5)
  return CHECKED
}

const createFakeSpending = (change: Partial<Spending>, spentByOthers: number) => {
  const booked: Pick<CostOfCheck, 'day' | 'cents'>[] = []
  const sumOf = (day: string) => booked.filter((entry) => entry.day === day).reduce((sum, { cents }) => sum + cents, 0)
  const sums: number[] = []
  const book = ({ day, cents }: Pick<CostOfCheck, 'day' | 'cents'>) => {
    booked.push({ day, cents })
    sums.push(sumOf(day))
  }
  const spending: Spending = {
    readCents: async (day) => ({ outcome: 'read', cents: sumOf(day), centsOfEverybody: sumOf(day) + spentByOthers }),
    reserve: async (price, { centsPerPersonAndDay, centsPerDay }) => {
      const sum = sumOf(price.day) + price.cents
      if (sum > centsPerPersonAndDay || sum + spentByOthers > centsPerDay) return { outcome: 'limit-reached' }
      book(price)
      return { outcome: 'reserved' }
    },
    add: async (cost) => {
      book(cost)
      return { outcome: 'saved' }
    },
    ...change,
  }
  return { spending, sumOf, readHighestSum: () => Math.max(0, ...sums) }
}

type Parts = {
  change?: Partial<Spending>
  answer?: () => Promise<FinderAnswer>
  usedTokens?: (typeof REAL_TOKENS)[]
  spentByOthers?: number
  makeFinder?: typeof createFinderWithoutRetries
  openReservations?: Set<HighestPrice>
}

const prepare = ({
  change = {},
  answer = async () => CHECKED,
  usedTokens = [REAL_TOKENS],
  spentByOthers = 0,
  makeFinder,
  openReservations = new Set(),
}: Parts = {}) => {
  let now = new Date(`${TODAY}T23:00:00.000Z`)
  const reportedTokens: unknown[] = []
  const reported: string[] = []
  const askClaude = vi.fn(answer)
  const fakeFinder: typeof createFinderWithoutRetries = (_name, reportTokens) => async () => {
    const found = await askClaude()
    usedTokens.forEach(reportTokens)
    return found
  }
  const money = createFakeSpending(change, spentByOthers)
  const check = createLimitedFinder(makeFinder ?? fakeFinder, {
    aiFinder,
    spending: money.spending,
    openReservations,
    readCurrentTime: () => now,
    reportFailure: (line) => reported.push(line),
  })(aiFinder.finder, (tokens) => reportedTokens.push(tokens))
  return {
    ...money,
    check,
    checkAll: async (count: number) => {
      const results = await checkThreads(makeThreads(count), check, (line) => reported.push(line))
      return results.map(({ answer }) => answer)
    },
    reported,
    reportedTokens,
    askClaude,
    startNextDay: () => {
      now = new Date(`${TOMORROW}T00:00:00.000Z`)
    },
  }
}

const answerWithoutNumbers: Parts['makeFinder'] = (_name, reportTokens) => {
  const answer = { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"questions": []}' }] }
  return createClaudeFinder(async () => answer as unknown as Anthropic.Message, aiFinder.finder, reportTokens)
}

const breakAfterAnswer = (): Parts['makeFinder'] => (_name, reportTokens) => async () => {
  reportTokens(REAL_TOKENS)
  throw new Error('Not readable')
}

test('while Claude reads a conversation the highest possible price is counted, and afterwards the real one', async () => {
  const seen: number[] = []
  const prepared = prepare({
    answer: async () => {
      seen.push(prepared.sumOf(TODAY))
      return CHECKED
    },
  })
  expect(await prepared.check(makeThread('a'))).toEqual(CHECKED)
  expect(seen).toEqual([HIGHEST_CENTS])
  expect(prepared.sumOf(TODAY)).toBe(REAL_CENTS)
  expect(prepared.reportedTokens).toEqual([REAL_TOKENS])
})

test('many conversations at once never cost more than the limit of the day', async () => {
  const { checkAll, readHighestSum, sumOf, askClaude } = prepare({ answer: answerSlowly })
  const answers = await checkAll(20)
  expect(readHighestSum()).toBeLessThanOrEqual(aiFinder.centsPerPersonAndDay)
  expect(sumOf(TODAY)).toBe(askClaude.mock.calls.length * REAL_CENTS)
  expect(answers.slice(0, 7)).toEqual(Array.from({ length: 7 }, () => CHECKED))
  expect(answers.slice(7)).toEqual(Array.from({ length: 13 }, () => AI_LIMIT_REACHED))
})

test('a conversation waits for the real price of the others instead of being called too expensive', async () => {
  const { checkAll, askClaude } = prepare({ answer: answerSlowly })
  expect(await checkAll(5)).toEqual(Array.from({ length: 5 }, () => CHECKED))
  expect(askClaude).toHaveBeenCalledTimes(5)
})

test('a check that ends after midnight is corrected on the day on which its price was reserved', async () => {
  const answer = Promise.withResolvers<FinderAnswer>()
  const { check, askClaude, startNextDay, sumOf } = prepare({ answer: () => answer.promise })
  const checked = check(makeThread('a'))
  await vi.waitFor(() => expect(askClaude).toHaveBeenCalled())
  expect(sumOf(TODAY)).toBe(HIGHEST_CENTS)
  startNextDay()
  answer.resolve(CHECKED)
  await checked
  expect([sumOf(TODAY), sumOf(TOMORROW)]).toEqual([REAL_CENTS, 0])
})

test('Claude is asked again on the next day', async () => {
  const { check, checkAll, startNextDay } = prepare()
  expect(await checkAll(8)).toContain(AI_LIMIT_REACHED)
  startNextDay()
  expect(await check(makeThread('a'))).toEqual(CHECKED)
})

test('Claude is not asked when all people together reached the limit of the day', async () => {
  const { check, askClaude } = prepare({ spentByOthers: aiFinder.centsPerDay - HIGHEST_CENTS + 1 })
  expect(await check(makeThread('a'))).toEqual(AI_LIMIT_REACHED)
  expect(askClaude).not.toHaveBeenCalled()
})

test('a person who comes while others are checked is told to come back in a few minutes, not tomorrow', async () => {
  const openReservations = new Set<HighestPrice>()
  const answer = Promise.withResolvers<FinderAnswer>()
  const other = prepare({ answer: () => answer.promise, openReservations })
  const checkOfOther = other.check(makeThread('a'))
  await vi.waitFor(() => expect(other.askClaude).toHaveBeenCalled())
  const late = prepare({ spentByOthers: aiFinder.centsPerDay - 1, openReservations })
  expect(await late.checkAll(3)).toEqual(Array.from({ length: 3 }, () => OTHERS_ARE_CHECKED_NOW))
  expect(late.askClaude).not.toHaveBeenCalled()
  answer.resolve(CHECKED)
  await checkOfOther
  expect(await late.check(makeThread('b'))).toEqual(AI_LIMIT_REACHED)
})

test('Claude is not asked when the sum of the day cannot be read after a refusal', async () => {
  const { check, askClaude } = prepare({
    spentByOthers: aiFinder.centsPerDay,
    change: { readCents: async () => DISK_IS_FULL },
  })
  expect(await check(makeThread('a'))).toEqual(DISK_IS_FULL)
  expect(askClaude).not.toHaveBeenCalled()
})

test('a conversation that is too long is not sent and costs nothing', async () => {
  const { check, askClaude, readHighestSum } = prepare()
  expect(await check(makeThread('a', 'x'.repeat(LONGEST_CONVERSATION_IN_BYTES)))).toEqual(CONVERSATION_TOO_LONG)
  expect(askClaude).not.toHaveBeenCalled()
  expect(readHighestSum()).toBe(0)
})

test('a check that failed after Claude told its cost is counted with the real price', async () => {
  const { check, sumOf, reported } = prepare({ makeFinder: breakAfterAnswer() })
  expect(await check(makeThread('a'))).toEqual(CLAUDE_DID_NOT_ANSWER)
  expect(sumOf(TODAY)).toBe(REAL_CENTS)
  expect(reported).toEqual(['A conversation could not be checked (unknown cause)'])
})

test('a check whose answer tells no numbers of tokens stays counted with the highest possible price', async () => {
  const { check, sumOf, reportedTokens } = prepare({ makeFinder: answerWithoutNumbers })
  await check(makeThread('a'))
  expect(sumOf(TODAY)).toBe(HIGHEST_CENTS)
  expect(reportedTokens).toEqual([])
})

test('when the person was deleted during the check, the log does not say that the highest price stays', async () => {
  const { check, reported } = prepare({ change: { add: async () => ({ outcome: 'person-is-gone' }) } })
  expect(await check(makeThread('a'))).toEqual(CHECKED)
  expect(reported).toEqual([expect.stringMatching(/person was deleted.*real price/)])
})

test('a price above the reserved one is counted, and one line of the log names the amounts', async () => {
  const { check, sumOf, reported } = prepare({ usedTokens: [{ input: 10, output: 20_000 }] })
  expect(await check(makeThread('a'))).toEqual(CHECKED)
  expect(sumOf(TODAY)).toBe(5)
  expect(reported).toEqual([
    'A check with Claude cost 5.0000 US cents, more than the 4.0000 that were counted before it',
  ])
})

test('Claude is not asked when the price could not be counted before', async () => {
  const { check, askClaude } = prepare({ change: { reserve: async () => DISK_IS_FULL } })
  expect(await check(makeThread('a'))).toEqual(DISK_IS_FULL)
  expect(askClaude).not.toHaveBeenCalled()
})

test('when the real price cannot be saved the paid result is kept and the higher price stays', async () => {
  const { check, sumOf, reported } = prepare({ change: { add: async () => DISK_IS_FULL } })
  expect(await check(makeThread('a'))).toEqual(CHECKED)
  expect(sumOf(TODAY)).toBe(HIGHEST_CENTS)
  expect(reported).toEqual([expect.stringMatching(/highest possible price.*The disk is full/)])
})

test('a conversation whose price was just counted is not sent when Claude refused the one before', async () => {
  const refusal = Promise.withResolvers<FinderAnswer>()
  const { check, askClaude, spending, sumOf } = prepare({ answer: () => refusal.promise })
  const { reserve } = spending
  spending.reserve = async (...wish) => {
    const reserved = await reserve(...wish)
    if (askClaude.mock.calls.length > 0) {
      refusal.reject(Object.assign(new Error('Wrong key'), { status: 401 }))
      await vi.waitFor(() => expect(sumOf(TODAY)).toBe(HIGHEST_CENTS))
    }
    return reserved
  }
  expect(await Promise.all([check(makeThread('a')), check(makeThread('b'))])).toEqual([
    CLAUDE_NOT_REACHED,
    CLAUDE_NOT_REACHED,
  ])
  expect(askClaude).toHaveBeenCalledTimes(1)
  expect(sumOf(TODAY)).toBe(0)
})

describe('a failed call of the real library', () => {
  let claude: FakeClaude
  beforeEach(async () => {
    claude = await startFakeClaude()
    for (const [name, value] of Object.entries(claude.environment)) vi.stubEnv(name, value)
  })
  afterEach(async () => {
    vi.unstubAllEnvs()
    await claude.close()
  })

  const prepareLibrary = (makeFinder = createFinderWithoutRetries) => prepare({ makeFinder })
  const makeImpatientFinder = createFinderWithin({ longestSilence: 50, longestCall: 60_000 })

  test.each([400, 413])('with the answer %i costs nothing, and the other conversations are sent', async (status) => {
    claude.behavior.answer = refuseWith(status)
    const { checkAll, sumOf, reported } = prepareLibrary()
    expect(await checkAll(7)).toEqual(Array.from({ length: 7 }, () => CONVERSATION_REFUSED))
    expect(claude.askedCount()).toBe(7)
    expect(sumOf(TODAY)).toBe(0)
    expect(reported.join()).not.toContain('Secret words')
  })

  test('because the spending limit at Anthropic is reached stops this load, and its words stay out of the log', async () => {
    claude.behavior.answer = refuseWith(400, `You have reached your specified API usage limits. ${SECRET_WORDS}`)
    const { checkAll, sumOf, reported } = prepareLibrary()
    expect(await checkAll(60)).toEqual(Array.from({ length: 60 }, () => SPENDING_LIMIT_AT_ANTHROPIC))
    expect(claude.askedCount()).toBeLessThanOrEqual(5)
    expect(sumOf(TODAY)).toBe(0)
    expect(reported.join()).not.toMatch(/Secret words|You have reached/)
  })

  test.each([401, 403, 429, 500, 529])(
    'with the answer %i costs nothing, and the rest of this load is not sent',
    async (status) => {
      claude.behavior.answer = refuseWith(status)
      const { checkAll, sumOf, reported } = prepareLibrary()
      expect(await checkAll(67)).toEqual(Array.from({ length: 67 }, () => CLAUDE_NOT_REACHED))
      expect(claude.askedCount()).toBeLessThanOrEqual(5)
      expect(sumOf(TODAY)).toBe(0)
      expect(reported).toContain(`A conversation could not be checked (${status})`)
    },
  )

  test('because a page of the network answered instead of Claude costs nothing, and the rest of this load is not sent', async () => {
    claude.behavior.answer = { page: `<html>\n<body>${SECRET_WORDS}, sign in to this network</body>\n</html>\n` }
    const { checkAll, sumOf, reported } = prepareLibrary()
    expect(await checkAll(67)).toEqual(Array.from({ length: 67 }, () => CLAUDE_NOT_REACHED))
    expect(claude.askedCount()).toBeLessThanOrEqual(5)
    expect(sumOf(TODAY)).toBe(0)
    expect(reported).toContain('A conversation could not be checked (not an answer of Claude)')
  })

  test('after a connection that broke before the first word keeps the highest price, because Claude may have read it', async () => {
    claude.behavior.answer = { events: [], afterwards: 'cut-connection' }
    const { checkAll, sumOf } = prepareLibrary()
    expect(await checkAll(1)).toEqual([CLAUDE_DID_NOT_ANSWER])
    expect(sumOf(TODAY)).toBe(HIGHEST_CENTS)
  })

  test.each<[string, FakeClaude['behavior']['answer']]>([
    ['a stream with a request id', { events: [], afterwards: 'end', headers: { 'request-id': 'req_invented' } }],
    ['a page with a request id', { page: '<html></html>\n', headers: { 'request-id': 'req_invented' } }],
    ['only signs of life', { events: [SIGN_OF_LIFE, SIGN_OF_LIFE], afterwards: 'end' }],
  ])('after %s and then a normal end keeps the highest price, because it can be from Claude', async (_name, answer) => {
    claude.behavior.answer = answer
    const { checkAll, sumOf, reported } = prepareLibrary()
    expect(await checkAll(1)).toEqual([CLAUDE_DID_NOT_ANSWER])
    expect(sumOf(TODAY)).toBe(HIGHEST_CENTS)
    expect(reported).toEqual(['A conversation could not be checked (unknown cause)'])
  })

  test('without a connection costs nothing, and the rest of this load is not sent', async () => {
    await claude.stopListening()
    const { checkAll, sumOf, reported } = prepareLibrary()
    expect(await checkAll(67)).toEqual(Array.from({ length: 67 }, () => CLAUDE_NOT_REACHED))
    expect(sumOf(TODAY)).toBe(0)
    expect(reported.length).toBeLessThanOrEqual(5)
    expect(reported).toContain('A conversation could not be checked (ECONNREFUSED)')
  })

  test.each([
    ['the server says 408', refuseWith(408), '408'],
    ['the server says 504', refuseWith(504), '504'],
    ['the server calls it a timeout', refuseWith(500, SECRET_WORDS, 'timeout_error'), '500'],
    ['Claude reports an error after the answer began', breakOffWith('overloaded_error'), 'unknown cause'],
    ['nobody answers', 'silence' as const, 'no answer in time'],
  ])('because %s stays counted, and the rest of this load is not sent', async (_name, answer, cause) => {
    claude.behavior.answer = answer
    const { check, checkAll, sumOf, reported } = prepareLibrary(makeImpatientFinder)
    expect(await check(makeThread('a'))).toEqual(CLAUDE_DID_NOT_ANSWER)
    expect(await checkAll(20)).toEqual(Array.from({ length: 20 }, () => CLAUDE_NOT_REACHED))
    expect(claude.askedCount()).toBe(1)
    expect(sumOf(TODAY)).toBe(HIGHEST_CENTS)
    expect(reported).toEqual([`A conversation could not be checked (${cause})`])
  })

  test.each<[string, Partial<Record<'input_tokens' | 'output_tokens', number>>]>([
    ['below zero', { input_tokens: 900, output_tokens: -1_000_000 }],
    ['missing', {}],
  ])('or an answer whose numbers are %s stays counted, and the answer is used', async (_name, usage) => {
    claude.behavior.answer = { reply: { ...NO_QUESTIONS.reply, usage } }
    const { check, sumOf, reportedTokens } = prepareLibrary()
    expect(await check(makeThread('a'))).toEqual(CHECKED)
    expect(sumOf(TODAY)).toBe(HIGHEST_CENTS)
    expect(reportedTokens).toEqual([])
  })

  test('that breaks off stays counted with the highest possible price', async () => {
    claude.behavior.answer = 'cut-connection'
    const { checkAll, sumOf } = prepareLibrary()
    expect(await checkAll(3)).toEqual([CLAUDE_DID_NOT_ANSWER, CLAUDE_DID_NOT_ANSWER, AI_LIMIT_REACHED])
    expect(claude.askedCount()).toBe(2)
    expect(sumOf(TODAY)).toBe(2 * HIGHEST_CENTS)
  })
})
