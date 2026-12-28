import { expect, test, vi } from 'vite-plus/test'
import { AI_LIMIT_REACHED, SPENDING_NOT_SAVED, type AiFinder } from '@open-requests/core/aiSpending'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import { countMostTokens } from '@open-requests/core/claudePrompt'
import type { FinderAnswer } from '@open-requests/core/questions'
import type { CostOfCheck, Spending } from '@open-requests/store/people'
import { createLimitedFinder } from './limitedFinder.ts'
import type { createFinder } from './finders.ts'

const { mia, anna } = inventedPeople
const makeThread = (id: string) =>
  makeCase(id, 'direct', 'Visit', [{ day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' }]).thread
const CHECKED: FinderAnswer = { outcome: 'checked', found: [] }
const failed = { outcome: 'failed' as const, reason: 'The disk is full' }
const aiFinder: AiFinder = {
  finder: 'claude-invented',
  price: { inputCentsPerMillion: 1_000_000, outputCentsPerMillion: 2_000_000, largeRequest: null },
  centsPerPersonAndDay: 10,
  centsPerDay: 100,
}
const PRICE_OF_ONE_CENT_PER_REPLY = { inputCentsPerMillion: 0, outputCentsPerMillion: 62.5, largeRequest: null }
const TOKENS_FOR_FOUR_CENTS = { input: 2, output: 1 }

const prepare = (
  change: Partial<Spending> = {},
  answer = async (): Promise<FinderAnswer> => CHECKED,
  { usedTokens = [TOKENS_FOR_FOUR_CENTS], price = aiFinder.price } = {},
) => {
  let now = new Date('2026-11-12T23:00:00.000Z')
  const costs: CostOfCheck[] = []
  const reported: unknown[] = []
  const askClaude = vi.fn(answer)
  const makeFinder: typeof createFinder = (_name, reportTokens) => async () => {
    usedTokens.forEach(reportTokens)
    return askClaude()
  }
  const spending: Spending = {
    readCents: async (day) => {
      const cents = costs.filter((cost) => cost.day === day).reduce((sum, cost) => sum + cost.cents, 0)
      return { outcome: 'read', cents, centsOfEverybody: cents }
    },
    add: async (cost) => {
      costs.push(cost)
      return { outcome: 'saved' }
    },
    ...change,
  }
  const check = createLimitedFinder(makeFinder, {
    aiFinder: { ...aiFinder, price },
    spending,
    readCurrentTime: () => now,
  })(aiFinder.finder, (tokens) => reported.push(tokens))
  return {
    check: (id: string) => check(makeThread(id)),
    costs,
    reported,
    askClaude,
    startNextDay: () => {
      now = new Date('2026-11-13T00:00:00.000Z')
    },
  }
}

test('every check with a paid finder is noted with its price', async () => {
  const { check, costs, reported } = prepare()
  expect(await check('a')).toEqual(CHECKED)
  expect(costs).toEqual([{ day: '2026-11-12', finder: 'claude-invented', tokens: TOKENS_FOR_FOUR_CENTS, cents: 4 }])
  expect(reported).toEqual([TOKENS_FOR_FOUR_CENTS])
})

test('Claude is not asked any more when the limit of the day is reached, and again on the next day', async () => {
  const { check, askClaude, startNextDay } = prepare()
  for (const id of ['a', 'b', 'c']) expect(await check(id)).toEqual(CHECKED)
  expect(await check('d')).toEqual(AI_LIMIT_REACHED)
  expect(askClaude).toHaveBeenCalledTimes(3)
  startNextDay()
  expect(await check('d')).toEqual(CHECKED)
})

test('Claude is not asked any more when all people together reached the limit of the day', async () => {
  const { check, askClaude } = prepare({
    readCents: async () => ({ outcome: 'read', cents: 0, centsOfEverybody: aiFinder.centsPerDay }),
  })
  expect(await check('a')).toEqual(AI_LIMIT_REACHED)
  expect(askClaude).not.toHaveBeenCalled()
})

test('a check that failed after Claude answered is paid and noted too', async () => {
  const { check, costs } = prepare({}, () => Promise.reject(new Error('Not readable')))
  await expect(check('a')).rejects.toThrow('Not readable')
  expect(costs).toHaveLength(1)
})

test('a call that breaks off without telling its cost is noted with the highest possible cost', async () => {
  const { check, costs, askClaude } = prepare({}, () => Promise.reject(new Error('No connection')), {
    usedTokens: [],
    price: PRICE_OF_ONE_CENT_PER_REPLY,
  })
  await expect(check('a')).rejects.toThrow('No connection')
  expect(costs).toEqual([
    { day: '2026-11-12', finder: 'claude-invented', tokens: countMostTokens(makeThread('a')), cents: 1 },
  ])
  for (let call = 2; call <= aiFinder.centsPerPersonAndDay; call += 1) await expect(check('a')).rejects.toThrow()
  expect(await check('a')).toEqual(AI_LIMIT_REACHED)
  expect(askClaude).toHaveBeenCalledTimes(aiFinder.centsPerPersonAndDay)
})

test('Claude is not asked when it is not known what was spent', async () => {
  const { check, askClaude } = prepare({ readCents: async () => failed })
  expect(await check('a')).toEqual(failed)
  expect(askClaude).not.toHaveBeenCalled()
})

test('after a cost that could not be saved nothing else is checked, and the paid result is kept', async () => {
  const { check, askClaude } = prepare({ add: async () => failed })
  expect(await check('a')).toEqual(CHECKED)
  expect(await check('b')).toEqual(SPENDING_NOT_SAVED)
  expect(askClaude).toHaveBeenCalledTimes(1)
})
