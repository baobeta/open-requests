import { describe, expect, test } from 'vite-plus/test'
import {
  calculateCents,
  describeFinderOfPeople,
  findPriceOfModel,
  MODELS_WITH_PRICE,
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
