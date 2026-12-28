import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { countOf } from './wording.ts'

export type FetchOptions = { query?: string | undefined; label?: string | undefined; limit?: string | undefined }

export type FetchWish = { query: string; label?: string; limit: number }

export type ThreadPage = { ids: string[]; nextPageToken: string | null }

export type FetchedCounts = { threadCount: number; emailCount: number; withoutTextCount: number; hasMore: boolean }

const LAST_30_DAYS = 'newer_than:30d'
const DEFAULT_THREAD_LIMIT = 50
export const HIGHEST_THREAD_LIMIT = 200

export const UNKNOWN_GMAIL_ANSWER: Failure = {
  outcome: 'failed',
  reason: 'Gmail sent an answer in a form that this tool does not know. Nothing was saved',
}

const failed = (reason: string): Failure => ({ outcome: 'failed', reason })

export const buildLabelQuery = (label: string): string => `label:"${label}" ${LAST_30_DAYS}`

export const findLabelProblem = (setting: string, label: string): string | null => {
  if (label === '') return `${setting} must not be empty`
  if (label.includes('"')) return `${setting} must not contain a double quotation mark`
  return label.includes('\\') ? `${setting} must not contain a backslash` : null
}

const readQuery = ({ query, label }: FetchOptions): { outcome: 'read'; query: string; label?: string } | Failure => {
  if (label === undefined) {
    return query?.trim() === ''
      ? failed(`--query must not be empty. Without it: ${LAST_30_DAYS}`)
      : { outcome: 'read', query: query ?? LAST_30_DAYS }
  }
  if (query !== undefined) return failed('Use either --label or --query, not both')
  const name = label.trim()
  const problem = findLabelProblem('--label', name)
  return problem === null ? { outcome: 'read', query: buildLabelQuery(name), label: name } : failed(problem)
}

export const readFetchWish = (options: FetchOptions): ({ outcome: 'read' } & FetchWish) | Failure => {
  const limit = Number(options.limit ?? DEFAULT_THREAD_LIMIT)
  if (!Number.isInteger(limit) || limit < 1 || limit > HIGHEST_THREAD_LIMIT) {
    return failed(`--limit must be a whole number from 1 to ${HIGHEST_THREAD_LIMIT}`)
  }
  const wish = readQuery(options)
  return wish.outcome === 'failed' ? wish : { ...wish, limit }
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
          `More threads match and were not fetched. Use a larger --limit, at most ${HIGHEST_THREAD_LIMIT}, or another --query or --label.`,
        ]
      : []),
  ].join(' ')
