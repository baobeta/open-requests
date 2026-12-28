import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { parseJson } from './json.ts'
import type { Thread } from './mail.ts'
import { threadSchema } from './pageList.ts'

export type FetchedMail = {
  fetchedAt: string
  ownAddress: string
  query: string
  label?: string | undefined
  threads: Thread[]
}

const fetchedMailSchema: z.ZodType<FetchedMail> = z.object({
  fetchedAt: z.string(),
  ownAddress: z.string().min(1),
  query: z.string(),
  label: z.string().optional(),
  threads: z.array(threadSchema),
})

export const writeFetchedMail = (mail: FetchedMail): string => `${JSON.stringify(mail, null, 2)}\n`

export const readFetchedMail = (text: string | null): { outcome: 'read'; mail: FetchedMail } | Failure => {
  const saved = fetchedMailSchema.safeParse(parseJson(text ?? ''))
  return saved.success
    ? { outcome: 'read', mail: saved.data }
    : { outcome: 'failed', reason: 'There are no fetched emails that can be read. Run npm run gmail-fetch first' }
}

export const nameGmailMailbox = ({ ownAddress, label }: FetchedMail): string =>
  `Gmail of ${ownAddress}${label === undefined ? '' : `, label ${label}`}`
