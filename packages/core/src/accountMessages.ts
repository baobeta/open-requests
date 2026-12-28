import { z } from 'zod'
import { parseJson } from './json.ts'

const accountAnswerSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('no-sign-in-needed') }),
  z.object({ outcome: z.literal('sign-in-needed') }),
  z.object({ outcome: z.literal('signed-in'), address: z.string() }),
])

export type AccountAnswer = z.infer<typeof accountAnswerSchema>

export const NO_SIGN_IN_NEEDED: AccountAnswer = { outcome: 'no-sign-in-needed' }
export const SIGN_IN_NEEDED: AccountAnswer = { outcome: 'sign-in-needed' }

export const readAccountAnswer = (text: string): AccountAnswer | null =>
  accountAnswerSchema.safeParse(parseJson(text)).data ?? null
