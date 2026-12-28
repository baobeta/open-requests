import type { Failure } from './commandResult.ts'

export type TokensUsed = { input: number; output: number }

type PricePerMillion = { inputCentsPerMillion: number; outputCentsPerMillion: number }

export type AiPrice = PricePerMillion & { largeRequest: (PricePerMillion & { aboveInputTokens: number }) | null }

export type AiFinder = { finder: string; price: AiPrice; centsPerPersonAndDay: number; centsPerDay: number }

export type SpentCents = { cents: number; centsOfEverybody: number }

const TOKENS_PER_PRICE = 1_000_000
const LENGTH_OF_A_DAY = 'YYYY-MM-DD'.length

const PRICES_OF_MODELS = new Map<string, AiPrice>([
  [
    'claude-haiku-5-5',
    {
      inputCentsPerMillion: 10,
      outputCentsPerMillion: 50,
      largeRequest: { aboveInputTokens: 100_000, inputCentsPerMillion: 50, outputCentsPerMillion: 250 },
    },
  ],
  ['claude-sonnet-5-6', { inputCentsPerMillion: 200, outputCentsPerMillion: 1_000, largeRequest: null }],
  ['claude-opus-5-6', { inputCentsPerMillion: 400, outputCentsPerMillion: 2_000, largeRequest: null }],
])

export const MODELS_WITH_PRICE = [...PRICES_OF_MODELS.keys()]

export const AI_LIMIT_REACHED: Failure = {
  outcome: 'failed',
  reason:
    'The limit for checks with Claude is reached for today. This conversation is checked when you open the page tomorrow',
}

export const SPENDING_NOT_SAVED: Failure = {
  outcome: 'failed',
  reason: 'The cost of the last check with Claude could not be saved, so no other conversation is checked now',
}

export const findPriceOfModel = (model: string): AiPrice | null => PRICES_OF_MODELS.get(model) ?? null

export const calculateCents = ({ input, output }: TokensUsed, price: AiPrice): number => {
  const { largeRequest } = price
  const used = largeRequest !== null && input > largeRequest.aboveInputTokens ? largeRequest : price
  return (input * used.inputCentsPerMillion + output * used.outputCentsPerMillion) / TOKENS_PER_PRICE
}

export const mayCheckWithAi = (
  { cents, centsOfEverybody }: SpentCents,
  { centsPerPersonAndDay, centsPerDay }: Pick<AiFinder, 'centsPerPersonAndDay' | 'centsPerDay'>,
): boolean => cents < centsPerPersonAndDay && centsOfEverybody < centsPerDay

export const nameDayOfSpending = (now: Date): string => now.toISOString().slice(0, LENGTH_OF_A_DAY)

export const describeFinderOfPeople = (aiFinder: AiFinder | null): string =>
  aiFinder === null
    ? 'The emails are checked with the word rules, which are free and stay on this computer'
    : `The emails of everybody who signs in are sent to Claude (${aiFinder.finder}). This costs money, at most about ${aiFinder.centsPerPersonAndDay} US cents per person and day, and at most about ${aiFinder.centsPerDay} US cents per day for everybody together`
