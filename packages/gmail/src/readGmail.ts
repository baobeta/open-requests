import type { Failure } from '@open-requests/core/commandResult'
import {
  chooseThreadsToRead,
  joinChanges,
  mergeWithLastFetch,
  NOTHING_KNOWN,
  NOTHING_READ,
  readHistoryPage,
  type KnownThreads,
  type ListedThreads,
  type MailChanges,
  type MergedList,
} from '@open-requests/core/gmailChanges'
import {
  readHistoryId,
  readOwnAddress,
  readThreadPage,
  UNKNOWN_GMAIL_ANSWER,
  type FetchWish,
} from '@open-requests/core/gmailFetch'
import {
  convertEachThread,
  findReasonForNothing,
  type AskedThread,
  type ReadThreads,
} from '@open-requests/core/gmailThread'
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

export type Waiting = {
  pause: (milliseconds: number, signal: AbortSignal) => Promise<unknown>
  signal: AbortSignal
}

export type Stopped = { outcome: 'stopped' }

export type MailRead = { outcome: 'read' } & Pick<ReadThreads, 'threads' | 'lastEmailAtOf'> & MergedList

export type GmailRead = MailRead & { ownAddress: string; historyId: string | null }

export type ChangesWish = FetchWish & KnownThreads & { historyId: string }

export type ChangesRead = MailRead & { historyId: string }

export type TooOld = { outcome: 'too-old' }

type FoundThreads = { outcome: 'found' } & ListedThreads

type FoundChanges = { outcome: 'found'; changes: MailChanges }

type NoAnswer = RefusedByGoogle | Stopped

const STOPPED: Stopped = { outcome: 'stopped' }
const TOO_OLD: TooOld = { outcome: 'too-old' }
const MILLISECONDS_PER_MINUTE = 60_000
const THREADS_AT_ONCE = 5

const askUntilStopped = async <Answer>(
  ask: () => Promise<Answer>,
  signal: AbortSignal,
): Promise<Answered<Answer> | NoAnswer> => {
  const stopped = Promise.withResolvers<Stopped>()
  const stop = (): void => stopped.resolve(STOPPED)
  signal.addEventListener('abort', stop)
  try {
    return signal.aborted ? STOPPED : await Promise.race([askGoogle(ask), stopped.promise])
  } finally {
    signal.removeEventListener('abort', stop)
  }
}

const pauseUntilStopped = async (milliseconds: number, { pause, signal }: Waiting): Promise<void> => {
  try {
    await pause(milliseconds, signal)
  } catch (error) {
    if (!signal.aborted) throw error
  }
}

const askPatiently = async <Answer>(
  ask: () => Promise<Answer>,
  waiting: Waiting,
  pausesLeft = MOST_PAUSES_IN_A_ROW,
): Promise<Answered<Answer> | NoAnswer> => {
  const asked = await askUntilStopped(ask, waiting.signal)
  if (asked.outcome !== 'refused' || pausesLeft === 0 || !mustWaitForGoogle(asked.problem)) return asked
  await pauseUntilStopped(PAUSE_IN_MINUTES * MILLISECONDS_PER_MINUTE, waiting)
  return askPatiently(ask, waiting, pausesLeft - 1)
}

const findThreads = async (
  gmail: GmailReader,
  { query, limit }: FetchWish,
  waiting: Waiting,
): Promise<FoundThreads | NoAnswer | Failure> => {
  const ids = new Set<string>()
  let pageToken: string | undefined
  do {
    const wish = { query, limit: limit - ids.size, pageToken }
    const listed = await askPatiently(() => gmail.listThreads(wish), waiting)
    if (listed.outcome !== 'answered') return listed
    const page = readThreadPage(listed.answer)
    if (page === null) return UNKNOWN_GMAIL_ANSWER
    for (const id of page.ids) ids.add(id)
    pageToken = page.nextPageToken ?? undefined
  } while (pageToken !== undefined && ids.size < limit)
  return { outcome: 'found', listedIds: [...ids], hasMore: pageToken !== undefined }
}

const askForThread = async (gmail: GmailReader, id: string): Promise<AskedThread> => {
  try {
    return { id, answer: await gmail.readThread(id), isGone: false }
  } catch (error) {
    if (isGoneAtGoogle(readGoogleProblem(error))) return { id, answer: null, isGone: true }
    throw error
  }
}

const askForThreads = async (
  gmail: GmailReader,
  ids: string[],
  waiting: Waiting,
): Promise<Answered<AskedThread[]> | NoAnswer> => {
  const threads: AskedThread[] = []
  for (let start = 0; start < ids.length; start += THREADS_AT_ONCE) {
    const group = ids.slice(start, start + THREADS_AT_ONCE)
    const read = await askPatiently(() => Promise.all(group.map((id) => askForThread(gmail, id))), waiting)
    if (read.outcome !== 'answered') return read
    threads.push(...read.answer)
  }
  return { outcome: 'answered', answer: threads }
}

const listIds = (threads: Thread[]): string[] => threads.map(({ id }) => id)

export const readGmail = async (
  gmail: GmailReader,
  wish: FetchWish,
  waiting: Waiting,
  known: KnownThreads = NOTHING_KNOWN,
): Promise<GmailRead | NoAnswer | Failure> => {
  const profile = await askPatiently(() => gmail.readProfile(), waiting)
  if (profile.outcome !== 'answered') return profile
  const ownAddress = readOwnAddress(profile.answer)
  if (ownAddress === null) return UNKNOWN_GMAIL_ANSWER
  const listed = await findThreads(gmail, wish, waiting)
  if (listed.outcome !== 'found') return listed
  const asked = await askForThreads(gmail, listed.listedIds, waiting)
  if (asked.outcome !== 'answered') return asked
  const read = convertEachThread(asked.answer, { ownAddress, decodeBody })
  return (
    findReasonForNothing(asked.answer, read) ?? {
      outcome: 'read',
      ownAddress,
      threads: read.threads,
      lastEmailAtOf: read.lastEmailAtOf,
      historyId: readHistoryId(profile.answer),
      ...mergeWithLastFetch(listed, known, { ...read, threadIds: listIds(read.threads) }),
    }
  )
}

const findChanges = async (
  gmail: GmailReader,
  startHistoryId: string,
  waiting: Waiting,
): Promise<FoundChanges | TooOld | NoAnswer | Failure> => {
  let found: MailChanges | null = null
  let pageToken: string | undefined
  do {
    const wish = { startHistoryId, pageToken }
    const listed = await askPatiently(() => gmail.listHistory(wish), waiting)
    if (listed.outcome === 'refused' && isGoneAtGoogle(listed.problem)) return TOO_OLD
    if (listed.outcome !== 'answered') return listed
    const page = readHistoryPage(listed.answer)
    if (page.outcome === 'failed') return page
    found = joinChanges(found === null ? [page] : [found, page])
    pageToken = page.nextPageToken ?? undefined
  } while (pageToken !== undefined)
  return { outcome: 'found', changes: found }
}

const readThreads = async (gmail: GmailReader, ids: string[], waiting: Waiting) => {
  if (ids.length === 0) return { outcome: 'converted' as const, read: NOTHING_READ }
  const profile = await askPatiently(() => gmail.readProfile(), waiting)
  if (profile.outcome !== 'answered') return profile
  const ownAddress = readOwnAddress(profile.answer)
  if (ownAddress === null) return UNKNOWN_GMAIL_ANSWER
  const asked = await askForThreads(gmail, ids, waiting)
  return asked.outcome === 'answered'
    ? { outcome: 'converted' as const, read: convertEachThread(asked.answer, { ownAddress, decodeBody }) }
    : asked
}

export const readChanges = async (
  gmail: GmailReader,
  wish: ChangesWish,
  waiting: Waiting,
): Promise<ChangesRead | TooOld | NoAnswer | Failure> => {
  const found = await findChanges(gmail, wish.historyId, waiting)
  if (found.outcome !== 'found') return found
  const { changedIds, historyId } = found.changes
  const listed = await findThreads(gmail, wish, waiting)
  if (listed.outcome !== 'found') return listed
  const converted = await readThreads(gmail, chooseThreadsToRead(listed.listedIds, changedIds, wish), waiting)
  if (converted.outcome !== 'converted') return converted
  const { read } = converted
  return {
    outcome: 'read',
    threads: read.threads,
    lastEmailAtOf: read.lastEmailAtOf,
    historyId,
    ...mergeWithLastFetch(listed, wish, { ...read, threadIds: listIds(read.threads) }),
  }
}
