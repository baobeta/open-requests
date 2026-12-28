import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { countOf } from './wording.ts'

export type FetchWish = { query: string; limit: number }

export type ThreadPage = { ids: string[]; nextPageToken: string | null }

export type FetchedCounts = { threadCount: number; emailCount: number; withoutTextCount: number; hasMore: boolean }

const DEFAULT_QUERY = 'newer_than:30d'
const DEFAULT_THREAD_LIMIT = 50
const HIGHEST_THREAD_LIMIT = 200

export const UNKNOWN_GMAIL_ANSWER: Failure = {
  outcome: 'failed',
  reason: 'Gmail sent an answer in a form that this tool does not know. Nothing was saved',
}

export const readFetchWish = ({
  query = DEFAULT_QUERY,
  limit: limitText = String(DEFAULT_THREAD_LIMIT),
}: {
  query?: string | undefined
  limit?: string | undefined
}): ({ outcome: 'read' } & FetchWish) | Failure => {
  const limit = Number(limitText)
  if (!Number.isInteger(limit) || limit < 1 || limit > HIGHEST_THREAD_LIMIT) {
    return { outcome: 'failed', reason: `--limit must be a whole number from 1 to ${HIGHEST_THREAD_LIMIT}` }
  }
  return query.trim() === ''
    ? { outcome: 'failed', reason: `--query must not be empty. Without it: ${DEFAULT_QUERY}` }
    : { outcome: 'read', query, limit }
}

const profileSchema = z.object({ emailAddress: z.string().min(1) })

export const readOwnAddress = (answer: unknown): string | null =>
  profileSchema.safeParse(answer).data?.emailAddress ?? null

const pageSchema = z.object({
  threads: z.array(z.object({ id: z.string().min(1) })).nullish(),
  nextPageToken: z.string().nullish(),
})

export const readThreadPage = (answer: unknown): ThreadPage | null => {
  const page = pageSchema.safeParse(answer)
  if (!page.success) return null
  return { ids: (page.data.threads ?? []).map(({ id }) => id), nextPageToken: page.data.nextPageToken || null }
}

export const describeFetchedMail = ({ threadCount, emailCount, withoutTextCount, hasMore }: FetchedCounts): string =>
  [
    `Fetched ${countOf(threadCount, 'thread')}, ${countOf(emailCount, 'email')}.`,
    ...(withoutTextCount > 0 ? [`${countOf(withoutTextCount, 'email')} had no readable text.`] : []),
    ...(hasMore
      ? [
          `More threads match and were not fetched. Use a larger --limit, at most ${HIGHEST_THREAD_LIMIT}, or another --query.`,
        ]
      : []),
  ].join(' ')
