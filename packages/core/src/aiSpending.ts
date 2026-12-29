import { z } from 'zod'
import type { Failure } from './commandResult.ts'

export type TokensUsed = { input: number; output: number }

type PricePerMillion = { inputCentsPerMillion: number; outputCentsPerMillion: number }

export type AiPrice = PricePerMillion & { largeRequest: (PricePerMillion & { aboveInputTokens: number }) | null }

export type AiLimits = { centsPerPersonAndDay: number; centsPerDay: number }

export type AiFinder = AiLimits & { finder: string; price: AiPrice }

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

export const OTHERS_ARE_CHECKED_NOW: Failure = {
  outcome: 'failed',
  reason: 'Other conversations are being checked right now. Open the page again in a few minutes',
}

export const findPriceOfModel = (model: string): AiPrice | null => PRICES_OF_MODELS.get(model) ?? null

export const calculateCents = ({ input, output }: TokensUsed, price: AiPrice): number => {
  const { largeRequest } = price
  const used = largeRequest !== null && input > largeRequest.aboveInputTokens ? largeRequest : price
  return (input * used.inputCentsPerMillion + output * used.outputCentsPerMillion) / TOKENS_PER_PRICE
}

const numberOfTokens = z.number().int().nonnegative()

const finishedAnswerSchema = z.object({
  stop_reason: z.string(),
  usage: z.object({ input_tokens: numberOfTokens, output_tokens: numberOfTokens }),
})

export const readTokensUsed = (answer: unknown): TokensUsed | null => {
  const { data } = finishedAnswerSchema.safeParse(answer)
  return data ? { input: data.usage.input_tokens, output: data.usage.output_tokens } : null
}

export const nameDayOfSpending = (now: Date): string => now.toISOString().slice(0, LENGTH_OF_A_DAY)

type CentsOfDay = { day: string; cents: number }

export const explainReachedLimit = (
  wish: CentsOfDay,
  spent: SpentCents,
  openReservations: CentsOfDay[],
  { centsPerPersonAndDay, centsPerDay }: AiLimits,
): Failure => {
  const openCents = openReservations.filter(({ day }) => day === wish.day).reduce((sum, { cents }) => sum + cents, 0)
  const fitsForPerson = spent.cents + wish.cents <= centsPerPersonAndDay
  const fitsWithoutRunningChecks = spent.centsOfEverybody - openCents + wish.cents <= centsPerDay
  return fitsForPerson && fitsWithoutRunningChecks ? OTHERS_ARE_CHECKED_NOW : AI_LIMIT_REACHED
}

export const describeFinderOfPeople = (aiFinder: AiFinder | null): string =>
  aiFinder === null
    ? 'The emails are checked with the word rules, which are free and stay on this computer'
    : `The emails of everybody who signs in are sent to Claude (${aiFinder.finder}). This costs money, at most ${aiFinder.centsPerPersonAndDay} US cents per person and day, and at most ${aiFinder.centsPerDay} US cents per day for everybody together. The highest possible price is counted before each check and corrected after it`
