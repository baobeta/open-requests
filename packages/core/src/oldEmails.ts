import { threadSchema } from './pageList.ts'
import type { FetchOfPerson } from './people.ts'
import type { ServerSettings } from './serverSettings.ts'
import { countOf } from './wording.ts'

export type KeepRule = Pick<ServerSettings, 'keepEmailsDays'> & { now: Date }

export type KeptThread = { threadId: string; content: unknown; fetchedAt: string; lastEmailAt: string | null }

const MILLISECONDS_PER_DAY = 24 * 60 * 60_000

const findLastTime = ({ content, fetchedAt, lastEmailAt }: KeptThread): number => {
  const emails = threadSchema.safeParse(content).data?.emails ?? []
  const times = [...emails.map(({ sentAt }) => sentAt), ...(lastEmailAt === null ? [] : [lastEmailAt])]
  const last = Math.max(...times.map((time) => Date.parse(time)))
  return Number.isFinite(last) ? last : Date.parse(fetchedAt)
}

export const findOldThreadIds = (stored: KeptThread[], { keepEmailsDays, now }: KeepRule): string[] => {
  const firstKeptTime = now.getTime() - keepEmailsDays * MILLISECONDS_PER_DAY
  return stored.filter((thread) => findLastTime(thread) < firstKeptTime).map(({ threadId }) => threadId)
}

export const forgetThreads = (lastFetch: FetchOfPerson, removedIds: string[]): FetchOfPerson => ({
  ...lastFetch,
  threadIds: lastFetch.threadIds.filter((id) => !removedIds.includes(id)),
})

export const describeKeptEmails = (keepEmailsDays: number): string =>
  `A conversation is deleted here ${countOf(keepEmailsDays, 'day')} after its last email.`
