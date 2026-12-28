import type { Failure } from '@open-requests/core/commandResult'
import {
  EVERY_THREAD_IS_GONE,
  readOwnAddress,
  readThreadPage,
  UNKNOWN_GMAIL_ANSWER,
  type FetchWish,
} from '@open-requests/core/gmailFetch'
import { convertGmailThreads } from '@open-requests/core/gmailThread'
import {
  isGoneAtGoogle,
  MOST_PAUSES_IN_A_ROW,
  mustWaitForGoogle,
  PAUSE_IN_MINUTES,
} from '@open-requests/core/googleProblem'
import type { Thread } from '@open-requests/core/mail'
import {
  askGoogle,
  decodeBody,
  readGoogleProblem,
  type Answered,
  type GmailReader,
  type RefusedByGoogle,
} from './googleClient.ts'

export type Waiting = { pause: (milliseconds: number) => Promise<unknown>; signal: AbortSignal }

export type Stopped = { outcome: 'stopped' }

export type GmailRead = {
  outcome: 'read'
  ownAddress: string
  threads: Thread[]
  leftOutCount: number
  withoutTextCount: number
  hasMore: boolean
}

type FoundThreads = { outcome: 'found'; ids: string[]; hasMore: boolean }

type NoAnswer = RefusedByGoogle | Stopped

const STOPPED: Stopped = { outcome: 'stopped' }
const MILLISECONDS_PER_MINUTE = 60_000
const THREADS_AT_ONCE = 5

const askPatiently = async <Answer>(
  ask: () => Promise<Answer>,
  waiting: Waiting,
  pausesLeft = MOST_PAUSES_IN_A_ROW,
): Promise<Answered<Answer> | NoAnswer> => {
  if (waiting.signal.aborted) return STOPPED
  const asked = await askGoogle(ask)
  if (asked.outcome === 'answered' || pausesLeft === 0 || !mustWaitForGoogle(asked.problem)) return asked
  await waiting.pause(PAUSE_IN_MINUTES * MILLISECONDS_PER_MINUTE)
  return askPatiently(ask, waiting, pausesLeft - 1)
}

const findThreads = async (
  gmail: GmailReader,
  { query, limit }: FetchWish,
  waiting: Waiting,
): Promise<FoundThreads | NoAnswer | Failure> => {
  const ids: string[] = []
  let pageToken: string | undefined
  do {
    const wish = { query, limit: limit - ids.length, pageToken }
    const listed = await askPatiently(() => gmail.listThreads(wish), waiting)
    if (listed.outcome !== 'answered') return listed
    const page = readThreadPage(listed.answer)
    if (page === null) return UNKNOWN_GMAIL_ANSWER
    ids.push(...page.ids)
    pageToken = page.nextPageToken ?? undefined
  } while (pageToken !== undefined && ids.length < limit)
  return { outcome: 'found', ids, hasMore: pageToken !== undefined }
}

const readThreadOrNothing = async (gmail: GmailReader, id: string): Promise<unknown[]> => {
  try {
    return [await gmail.readThread(id)]
  } catch (error) {
    if (isGoneAtGoogle(readGoogleProblem(error))) return []
    throw error
  }
}

const readThreads = async (
  gmail: GmailReader,
  ids: string[],
  waiting: Waiting,
): Promise<Answered<unknown[]> | NoAnswer> => {
  const threads: unknown[] = []
  for (let start = 0; start < ids.length; start += THREADS_AT_ONCE) {
    const group = ids.slice(start, start + THREADS_AT_ONCE)
    const read = await askPatiently(() => Promise.all(group.map((id) => readThreadOrNothing(gmail, id))), waiting)
    if (read.outcome !== 'answered') return read
    threads.push(...read.answer.flat())
  }
  return { outcome: 'answered', answer: threads }
}

export const readGmail = async (
  gmail: GmailReader,
  wish: FetchWish,
  waiting: Waiting,
): Promise<GmailRead | NoAnswer | Failure> => {
  const profile = await askPatiently(() => gmail.readProfile(), waiting)
  if (profile.outcome !== 'answered') return profile
  const ownAddress = readOwnAddress(profile.answer)
  if (ownAddress === null) return UNKNOWN_GMAIL_ANSWER
  const found = await findThreads(gmail, wish, waiting)
  if (found.outcome !== 'found') return found
  const read = await readThreads(gmail, found.ids, waiting)
  if (read.outcome !== 'answered') return read
  if (found.ids.length > 0 && read.answer.length === 0) return EVERY_THREAD_IS_GONE
  const converted = convertGmailThreads(read.answer, { ownAddress, decodeBody })
  if (converted.outcome === 'failed') return converted
  const goneCount = found.ids.length - read.answer.length
  return {
    outcome: 'read',
    ownAddress,
    threads: converted.threads,
    leftOutCount: goneCount + converted.leftOutCount,
    withoutTextCount: converted.withoutTextCount,
    hasMore: found.hasMore,
  }
}
