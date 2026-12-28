import { describe, expect, test } from 'vite-plus/test'
import {
  calculateCents,
  describeFinderOfPeople,
  findPriceOfModel,
  mayCheckWithAi,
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
  test('lets a thread be checked until the money of the day is spent', () => {
    expect(mayCheckWithAi({ cents: 0, centsOfEverybody: 0 }, aiFinder)).toBe(true)
    expect(mayCheckWithAi({ cents: 19.99, centsOfEverybody: 19.99 }, aiFinder)).toBe(true)
    expect(mayCheckWithAi({ cents: 20, centsOfEverybody: 20 }, aiFinder)).toBe(false)
    expect(mayCheckWithAi({ cents: 20.01, centsOfEverybody: 20.01 }, aiFinder)).toBe(false)
  })

  test('stops everybody when the money for all people together is spent', () => {
    expect(mayCheckWithAi({ cents: 0, centsOfEverybody: 49.99 }, aiFinder)).toBe(true)
    expect(mayCheckWithAi({ cents: 0, centsOfEverybody: 50 }, aiFinder)).toBe(false)
  })

  test('stops everything when it is not known what was spent', () => {
    expect(mayCheckWithAi({ cents: Number.NaN, centsOfEverybody: 0 }, aiFinder)).toBe(false)
    expect(mayCheckWithAi({ cents: 0, centsOfEverybody: Number.NaN }, aiFinder)).toBe(false)
  })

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

  test('is known for the usual models only, and never guessed', () => {
    expect(findPriceOfModel('claude-haiku-5-5')).toMatchObject({ inputCentsPerMillion: 10, outputCentsPerMillion: 50 })
    expect(findPriceOfModel('claude-invented')).toBeNull()
    expect(findPriceOfModel('toString')).toBeNull()
  })
})

test('the person who starts the page reads whether emails leave this computer, and what it can cost', () => {
  expect(describeFinderOfPeople(null)).toContain('free')
  expect(describeFinderOfPeople(aiFinder)).toMatch(
    /sent to Claude \(claude-invented\).*at most about 20 US cents per person and day.*50 US cents per day/,
  )
})
