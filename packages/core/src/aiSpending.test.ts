import { describe, expect, test } from 'vite-plus/test'
import {
  AI_LIMIT_REACHED,
  calculateCents,
  describeFinderOfPeople,
  explainReachedLimit,
  findPriceOfModel,
  MODELS_WITH_PRICE,
  OTHERS_ARE_CHECKED_NOW,
  readTokensUsed,
  nameDayOfSpending,
  type AiFinder,
} from './aiSpending.ts'

const price = {
  inputCentsPerMillion: 100,
  outputCentsPerMillion: 500,
  largeRequest: { aboveInputTokens: 1_000, inputCentsPerMillion: 200, outputCentsPerMillion: 1_000 },
}
const aiFinder: AiFinder = { finder: 'claude-invented', price, centsPerPersonAndDay: 20, centsPerDay: 50 }

describe('the limit of a paid finder', () => {
  test('starts again on the next day', () => {
    expect(nameDayOfSpending(new Date('2026-11-12T23:59:59.999Z'))).toBe('2026-11-12')
    expect(nameDayOfSpending(new Date('2026-11-13T00:00:00.000Z'))).toBe('2026-11-13')
  })
})

describe('a price that does not fit into the limit', () => {
  const DAY = '2026-11-12'
  const wish = { day: DAY, cents: 4 }
  const limits = { centsPerPersonAndDay: 20, centsPerDay: 50 }
  const explain = (spent: { cents: number; centsOfEverybody: number }, open: { day: string; cents: number }[]) =>
    explainReachedLimit(wish, spent, open, limits)

  test('fits again in a few minutes when only the running checks of others take the place', () => {
    const others = [
      { day: DAY, cents: 20 },
      { day: DAY, cents: 19 },
    ]
    expect(explain({ cents: 0, centsOfEverybody: 50 }, others)).toEqual(OTHERS_ARE_CHECKED_NOW)
    expect(explain({ cents: 16, centsOfEverybody: 85 }, others)).toEqual(OTHERS_ARE_CHECKED_NOW)
    expect(OTHERS_ARE_CHECKED_NOW.reason).not.toMatch(/tomorrow|limit/)
  })

  test.each([
    ['nothing is running', { cents: 0, centsOfEverybody: 47 }, []],
    ['too much is really spent', { cents: 0, centsOfEverybody: 50 }, [{ day: DAY, cents: 3 }]],
    ['the running checks belong to another day', { cents: 0, centsOfEverybody: 50 }, [{ day: '2026-11-11', cents: 9 }]],
    ['the person has nothing left', { cents: 17, centsOfEverybody: 50 }, [{ day: DAY, cents: 30 }]],
  ])('has to wait for tomorrow when %s', (_name, spent, open) => {
    expect(explain(spent, open)).toEqual(AI_LIMIT_REACHED)
  })
})

describe('the numbers of tokens that Claude tells', () => {
  const read = (usage: unknown, stopReason: string | null = 'end_turn') =>
    readTokensUsed({ id: 'message', stop_reason: stopReason, usage })

  test('are taken from a finished answer', () => {
    expect(read({ input_tokens: 900, output_tokens: 0, service_tier: 'standard' })).toEqual({ input: 900, output: 0 })
  })

  test.each<[string, unknown]>([
    ['are missing', undefined],
    ['are empty', {}],
    ['are not whole', { input_tokens: 0.5, output_tokens: 80 }],
    ['are below zero', { input_tokens: -1_000_000, output_tokens: 80 }],
    ['are texts', { input_tokens: '900', output_tokens: 80 }],
    ['are not numbers', { input_tokens: 900, output_tokens: Number.NaN }],
    ['are endless', { input_tokens: 900, output_tokens: Number.POSITIVE_INFINITY }],
  ])('are not believed when they %s', (_name, usage) => {
    expect(read(usage)).toBeNull()
  })

  test('are not believed before the answer is finished', () => {
    expect(read({ input_tokens: 900, output_tokens: 1 }, null)).toBeNull()
  })
})

describe('the price of a check', () => {
  test('counts what Claude read and what it wrote', () => {
    expect(calculateCents({ input: 1_000, output: 200 }, price)).toBeCloseTo(0.2)
  })

  test('is higher for a very long conversation when the model has such a price', () => {
    expect(calculateCents({ input: 1_001, output: 200 }, price)).toBeCloseTo(0.4002)
    expect(calculateCents({ input: 1_001, output: 0 }, { ...price, largeRequest: null })).toBeCloseTo(0.1001)
  })

  test('is the one that Anthropic published, for every model with a price', () => {
    const pricesOfAnthropic = {
      'claude-haiku-5-5': {
        inputCentsPerMillion: 10,
        outputCentsPerMillion: 50,
        largeRequest: { aboveInputTokens: 100_000, inputCentsPerMillion: 50, outputCentsPerMillion: 250 },
      },
      'claude-sonnet-5-6': { inputCentsPerMillion: 200, outputCentsPerMillion: 1_000, largeRequest: null },
      'claude-opus-5-6': { inputCentsPerMillion: 400, outputCentsPerMillion: 2_000, largeRequest: null },
    }
    expect(Object.fromEntries(MODELS_WITH_PRICE.map((model) => [model, findPriceOfModel(model)]))).toEqual(
      pricesOfAnthropic,
    )
  })

  test('is known for the usual models only, and never guessed', () => {
    expect(findPriceOfModel('claude-invented')).toBeNull()
    expect(findPriceOfModel('toString')).toBeNull()
  })
})

test('the person who starts the page reads whether emails leave this computer, and what it can cost', () => {
  expect(describeFinderOfPeople(null)).toContain('free')
  expect(describeFinderOfPeople(aiFinder)).toMatch(
    /sent to Claude \(claude-invented\).*at most 20 US cents per person and day.*at most 50 US cents per day.*highest possible price is counted before each check and corrected after it/,
  )
})
