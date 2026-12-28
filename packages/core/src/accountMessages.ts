import { z } from 'zod'
import { parseJson } from './json.ts'

const mailboxSchema = z.object({
  fetchedAt: z.string().nullable(),
  hasMore: z.boolean(),
  isFetching: z.boolean(),
  needsSignIn: z.boolean(),
  problem: z.string().nullable(),
})

const accountAnswerSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('no-sign-in-needed') }),
  z.object({ outcome: z.literal('sign-in-needed') }),
  z.object({ outcome: z.literal('signed-in'), address: z.string(), mailbox: mailboxSchema }),
])

export type MailboxState = z.infer<typeof mailboxSchema>

export type AccountAnswer = z.infer<typeof accountAnswerSchema>

export const NO_SIGN_IN_NEEDED: AccountAnswer = { outcome: 'no-sign-in-needed' }
export const SIGN_IN_NEEDED: AccountAnswer = { outcome: 'sign-in-needed' }

export const readAccountAnswer = (text: string): AccountAnswer | null =>
  accountAnswerSchema.safeParse(parseJson(text)).data ?? null
