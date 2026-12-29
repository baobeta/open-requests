import { DAYS_OF_FETCHED_EMAILS } from './gmailFetch.ts'
import { threadSchema } from './pageList.ts'
import type { FetchOfPerson } from './people.ts'
import type { ServerSettings } from './serverSettings.ts'
import { countOf } from './wording.ts'

export type KeepRule = Pick<ServerSettings, 'keepEmailsDays'> & { now: Date }

export type KeptThread = { threadId: string; content: unknown; fetchedAt: string; lastEmailAt: string | null }

const MILLISECONDS_PER_DAY = 24 * 60 * 60_000
const PAUSE_BETWEEN_REMOVALS_IN_MILLISECONDS = MILLISECONDS_PER_DAY
const PAUSE_AFTER_FAILED_REMOVAL_IN_MILLISECONDS = 60_000
const DAYS_SURELY_LISTED = DAYS_OF_FETCHED_EMAILS - 1

const findLastTime = ({ content, fetchedAt, lastEmailAt }: KeptThread): number => {
  const emails = threadSchema.safeParse(content).data?.emails ?? []
  const times = [...emails.map(({ sentAt }) => sentAt), ...(lastEmailAt === null ? [] : [lastEmailAt])]
  const last = Math.max(...times.map((time) => Date.parse(time)))
  return Number.isFinite(last) ? last : Date.parse(fetchedAt)
}

const isOlderThan = (thread: KeptThread, days: number, now: Date): boolean =>
  findLastTime(thread) < now.getTime() - days * MILLISECONDS_PER_DAY

export const findOldThreadIds = (stored: KeptThread[], { keepEmailsDays, now }: KeepRule): string[] =>
  stored.filter((thread) => isOlderThan(thread, keepEmailsDays, now)).map(({ threadId }) => threadId)

export const sortOutUnlisted = (
  stored: KeptThread[],
  before: FetchOfPerson | null,
  fetched: FetchOfPerson,
): { removedIds: string[]; lastFetch: FetchOfPerson } => {
  const listedWithoutEmails = [...fetched.leftOutIds, ...Object.keys(fetched.withoutTextOf)]
  const isTooOldForTheList = (thread: KeptThread): boolean =>
    before?.label === fetched.label &&
    !listedWithoutEmails.includes(thread.threadId) &&
    isOlderThan(thread, DAYS_SURELY_LISTED, new Date(fetched.fetchedAt))
  const unlisted = stored.filter(({ threadId }) => !fetched.threadIds.includes(threadId))
  const stayingIds = unlisted.filter(isTooOldForTheList).map(({ threadId }) => threadId)
  return {
    removedIds: unlisted.map(({ threadId }) => threadId).filter((id) => !stayingIds.includes(id)),
    lastFetch: { ...fetched, threadIds: [...fetched.threadIds, ...stayingIds] },
  }
}

export const forgetThreads = (lastFetch: FetchOfPerson, removedIds: string[]): FetchOfPerson => ({
  ...lastFetch,
  threadIds: lastFetch.threadIds.filter((id) => !removedIds.includes(id)),
})

export const chooseRemovalPause = (outcome: 'removed' | 'failed'): number =>
  outcome === 'failed' ? PAUSE_AFTER_FAILED_REMOVAL_IN_MILLISECONDS : PAUSE_BETWEEN_REMOVALS_IN_MILLISECONDS

export const describeKeptEmails = (keepEmailsDays: number): string =>
  `A conversation is deleted here ${countOf(keepEmailsDays, 'day')} after its last email. While its last email is less than ${countOf(DAYS_SURELY_LISTED, 'day')} old, it also leaves when you delete it in Gmail or take its label away.`
