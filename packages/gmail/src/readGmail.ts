import type { Failure } from '@open-requests/core/commandResult'
import { readOwnAddress, readThreadPage, UNKNOWN_GMAIL_ANSWER, type FetchWish } from '@open-requests/core/gmailFetch'
import { convertGmailThreads } from '@open-requests/core/gmailThread'
import {
  MOST_PAUSES_IN_A_ROW,
  mustWaitForGoogle,
  PAUSE_IN_MINUTES,
  PAUSE_NOTICE,
} from '@open-requests/core/googleProblem'
import type { Thread } from '@open-requests/core/mail'
import { askGoogle, decodeBody, type Answered, type GmailReader, type RefusedByGoogle } from './googleClient.ts'

export type Waiting = { pause: (milliseconds: number) => Promise<unknown>; say: (text: string) => void }

export type GmailRead = {
  outcome: 'read'
  ownAddress: string
  threads: Thread[]
  withoutTextCount: number
  hasMore: boolean
}

type FoundThreads = { outcome: 'found'; ids: string[]; hasMore: boolean }

const MILLISECONDS_PER_MINUTE = 60_000
const THREADS_AT_ONCE = 5

const askPatiently = async <Answer>(
  ask: () => Promise<Answer>,
  { pause, say }: Waiting,
  pausesLeft = MOST_PAUSES_IN_A_ROW,
): Promise<Answered<Answer> | RefusedByGoogle> => {
  const asked = await askGoogle(ask)
  if (asked.outcome === 'answered' || pausesLeft === 0 || !mustWaitForGoogle(asked.problem)) return asked
  say(PAUSE_NOTICE)
  await pause(PAUSE_IN_MINUTES * MILLISECONDS_PER_MINUTE)
  return askPatiently(ask, { pause, say }, pausesLeft - 1)
}

const findThreads = async (
  gmail: GmailReader,
  { query, limit }: FetchWish,
  waiting: Waiting,
): Promise<FoundThreads | RefusedByGoogle | Failure> => {
  const ids: string[] = []
  let pageToken: string | undefined
  do {
    const wish = { query, limit: limit - ids.length, pageToken }
    const listed = await askPatiently(() => gmail.listThreads(wish), waiting)
    if (listed.outcome === 'refused') return listed
    const page = readThreadPage(listed.answer)
    if (page === null) return UNKNOWN_GMAIL_ANSWER
    ids.push(...page.ids)
    pageToken = page.nextPageToken ?? undefined
  } while (pageToken !== undefined && ids.length < limit)
  return { outcome: 'found', ids, hasMore: pageToken !== undefined }
}

const readThreads = async (
  gmail: GmailReader,
  ids: string[],
  waiting: Waiting,
): Promise<Answered<unknown[]> | RefusedByGoogle> => {
  const threads: unknown[] = []
  for (let start = 0; start < ids.length; start += THREADS_AT_ONCE) {
    const group = ids.slice(start, start + THREADS_AT_ONCE)
    const read = await askPatiently(() => Promise.all(group.map((id) => gmail.readThread(id))), waiting)
    if (read.outcome === 'refused') return read
    threads.push(...read.answer)
  }
  return { outcome: 'answered', answer: threads }
}

export const readGmail = async (
  gmail: GmailReader,
  wish: FetchWish,
  waiting: Waiting,
): Promise<GmailRead | RefusedByGoogle | Failure> => {
  const profile = await askPatiently(() => gmail.readProfile(), waiting)
  if (profile.outcome === 'refused') return profile
  const ownAddress = readOwnAddress(profile.answer)
  if (ownAddress === null) return UNKNOWN_GMAIL_ANSWER
  const found = await findThreads(gmail, wish, waiting)
  if (found.outcome !== 'found') return found
  const read = await readThreads(gmail, found.ids, waiting)
  if (read.outcome === 'refused') return read
  const converted = convertGmailThreads(read.answer, { ownAddress, decodeBody })
  if (converted.outcome === 'failed') return converted
  const { threads, withoutTextCount } = converted
  return { outcome: 'read', ownAddress, threads, withoutTextCount, hasMore: found.hasMore }
}
