import { z } from 'zod'
import type { Failure } from './commandResult.ts'

export type FetchWish = { query: string; label: string; limit: number }

export type ThreadPage = { ids: string[]; nextPageToken: string | null }

export const DAYS_OF_FETCHED_EMAILS = 30
export const HIGHEST_THREAD_LIMIT = 200

export const UNKNOWN_GMAIL_ANSWER: Failure = {
  outcome: 'failed',
  reason: 'Gmail sent an answer in a form that this tool does not know. Nothing was saved',
}

export const EVERY_THREAD_IS_GONE: Failure = {
  outcome: 'failed',
  reason: 'Every email that Gmail listed was gone before it could be read. Nothing was saved. Try again later',
}

export const buildLabelQuery = (label: string): string => `label:"${label}" newer_than:${DAYS_OF_FETCHED_EMAILS}d`

export const findLabelProblem = (setting: string, label: string): string | null => {
  if (label === '') return `${setting} must not be empty`
  if (label.includes('"')) return `${setting} must not contain a double quotation mark`
  return label.includes('\\') ? `${setting} must not contain a backslash` : null
}

const profileSchema = z.object({ emailAddress: z.string().min(1) })

export const readOwnAddress = (answer: unknown): string | null =>
  profileSchema.safeParse(answer).data?.emailAddress ?? null

const placeSchema = z.object({ historyId: z.string().min(1) })

export const readHistoryId = (answer: unknown): string | null => placeSchema.safeParse(answer).data?.historyId ?? null

const pageSchema = z.object({
  threads: z.array(z.object({ id: z.string().min(1) })).nullish(),
  nextPageToken: z.string().nullish(),
})

export const readThreadPage = (answer: unknown): ThreadPage | null => {
  const page = pageSchema.safeParse(answer)
  if (!page.success) return null
  return { ids: (page.data.threads ?? []).map(({ id }) => id), nextPageToken: page.data.nextPageToken || null }
}
