import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { parseJson } from './json.ts'
import type { Thread } from './mail.ts'
import { threadSchema } from './pageList.ts'
import type { StoredThread } from './threadChecks.ts'

type FetchDetails = { fetchedAt: string; ownAddress: string; query: string; label?: string | undefined }

export type FetchedMail = FetchDetails & { threads: Thread[] }

export type LastFetch = FetchDetails & { threadIds: string[] }

const fetchDetailsSchema = z.object({
  fetchedAt: z.string(),
  ownAddress: z.string().min(1),
  query: z.string(),
  label: z.string().optional(),
})

const fetchedMailSchema: z.ZodType<FetchedMail> = fetchDetailsSchema.extend({ threads: z.array(threadSchema) })

const lastFetchSchema: z.ZodType<LastFetch> = fetchDetailsSchema.extend({ threadIds: z.array(z.string()) })

const NOTHING_FETCHED: Failure = {
  outcome: 'failed',
  reason: 'There are no fetched emails that can be read. Run vp run gmail-fetch first',
}

export const readFetchedMail = (text: string | null): { outcome: 'read'; mail: FetchedMail } | Failure => {
  const saved = fetchedMailSchema.safeParse(parseJson(text ?? ''))
  return saved.success ? { outcome: 'read', mail: saved.data } : NOTHING_FETCHED
}

export const writeLastFetch = (lastFetch: LastFetch): string => `${JSON.stringify(lastFetch, null, 2)}\n`

export const readLastFetch = (text: string | null): { outcome: 'read'; lastFetch: LastFetch } | Failure => {
  const saved = lastFetchSchema.safeParse(parseJson(text ?? ''))
  return saved.success ? { outcome: 'read', lastFetch: saved.data } : NOTHING_FETCHED
}

export const chooseFetchedThreads = (
  { threadIds }: Pick<LastFetch, 'threadIds'>,
  stored: StoredThread[],
): { outcome: 'read'; threads: Thread[] } | Failure => {
  const threadsById = new Map(stored.map(({ thread }) => [thread.id, thread]))
  const threads = threadIds.flatMap((id) => threadsById.get(id) ?? [])
  return threads.length === threadIds.length ? { outcome: 'read', threads } : NOTHING_FETCHED
}

export const nameGmailMailbox = ({ ownAddress, label }: Pick<FetchDetails, 'ownAddress' | 'label'>): string =>
  `Gmail of ${ownAddress}${label === undefined ? '' : `, label ${label}`}`
