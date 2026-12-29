import { z } from 'zod'
import { PERMISSIONS_AT_GOOGLE } from './gmailSignIn.ts'
import { parseJson } from './json.ts'
import type { ServerSettings } from './serverSettings.ts'
import type { Withdrawal } from './signIn.ts'

const mailboxSchema = z.object({
  fetchedAt: z.string().nullable(),
  hasMore: z.boolean(),
  leftOutCount: z.number(),
  isFetching: z.boolean(),
  needsSignIn: z.boolean(),
  problem: z.string().nullable(),
  nextFetchAt: z.string().nullable(),
  isPlanned: z.boolean(),
})

const emailUseSchema = z.object({
  label: z.string(),
  checkEveryMinutes: z.number(),
  keepEmailsDays: z.number(),
  isSentToClaude: z.boolean(),
})

const accountAnswerSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('no-sign-in-needed') }),
  z.object({ outcome: z.literal('sign-in-needed'), emailUse: emailUseSchema }),
  z.object({
    outcome: z.literal('signed-in'),
    personId: z.string(),
    address: z.string(),
    emailUse: emailUseSchema,
    mailbox: mailboxSchema,
  }),
])

export type MailboxState = z.infer<typeof mailboxSchema>

export type EmailUse = z.infer<typeof emailUseSchema>

export type AccountAnswer = z.infer<typeof accountAnswerSchema>

export const NO_SIGN_IN_NEEDED: AccountAnswer = { outcome: 'no-sign-in-needed' }

export const describeEmailUse = ({
  label,
  checkEveryMinutes,
  keepEmailsDays,
  aiFinder,
}: Pick<ServerSettings, 'label' | 'checkEveryMinutes' | 'keepEmailsDays' | 'aiFinder'>): EmailUse => ({
  label,
  checkEveryMinutes,
  keepEmailsDays,
  isSentToClaude: aiFinder !== null,
})

export const needSignIn = (emailUse: EmailUse): AccountAnswer => ({ outcome: 'sign-in-needed', emailUse })

export const readAccountAnswer = (text: string): AccountAnswer | null =>
  accountAnswerSchema.safeParse(parseJson(text)).data ?? null

const fetchStartSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('started') }),
  z.object({ outcome: z.literal('not-started'), reason: z.string() }),
])

export type FetchStart = z.infer<typeof fetchStartSchema>

export const readFetchStart = (text: string): FetchStart | null =>
  fetchStartSchema.safeParse(parseJson(text)).data ?? null

const deletionSchema = z.object({ outcome: z.literal('deleted'), notice: z.string().nullable() })

export type DeletionAnswer = z.infer<typeof deletionSchema>

const PERMISSION_STILL_THERE = `They are deleted from the database, but Google did not confirm that the permission ended. Remove this tool at ${PERMISSIONS_AT_GOOGLE}`

export const describeDeletion = ({ outcome }: Withdrawal): DeletionAnswer => ({
  outcome: 'deleted',
  notice: outcome === 'withdrawn' ? null : PERMISSION_STILL_THERE,
})

export const reportPermissionLeft = (cause: string): string =>
  `The permission of a deleted person is still at Google (${cause}). The person can remove it at ${PERMISSIONS_AT_GOOGLE}`

export const reportTracesLeft = (cause: string): string =>
  `Deleted emails can still be in the files of the database (${cause})`

export const readDeletionAnswer = (text: string): DeletionAnswer | null =>
  deletionSchema.safeParse(parseJson(text)).data ?? null
