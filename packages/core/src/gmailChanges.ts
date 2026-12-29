import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { UNKNOWN_GMAIL_ANSWER } from './gmailFetch.ts'
import { SKIPPED_LABELS, type ReadThreads } from './gmailThread.ts'

export type MailChanges = { changedIds: string[]; historyId: string }

export type HistoryPage = { outcome: 'read'; nextPageToken: string | null } & MailChanges

export type KnownThreads = Pick<ReadThreads, 'leftOutIds' | 'withoutTextOf'> & { threadIds: string[] }

export type ListedThreads = { listedIds: string[]; hasMore: boolean }

export type MergedList = KnownThreads & { hasMore: boolean; leftOutCount: number; withoutTextCount: number }

export const NOTHING_KNOWN: KnownThreads = { threadIds: [], leftOutIds: [], withoutTextOf: {} }

export const NOTHING_READ: ReadThreads = {
  threads: [],
  readIds: [],
  goneIds: [],
  leftOutIds: [],
  withoutTextOf: {},
  lastEmailAtOf: {},
}

const labelIdsSchema = z.array(z.string()).nullish()

const messageSchema = z.object({ threadId: z.string().min(1) })

const changesOfEmailsSchema = z.array(z.object({ message: messageSchema })).nullish()

const changesOfLabelsSchema = z.array(z.object({ labelIds: labelIdsSchema, message: messageSchema })).nullish()

const historyPageSchema = z.object({
  history: z
    .array(
      z.object({
        messagesAdded: changesOfEmailsSchema,
        messagesDeleted: changesOfEmailsSchema,
        labelsAdded: changesOfLabelsSchema,
        labelsRemoved: changesOfLabelsSchema,
      }),
    )
    .nullish(),
  historyId: z.string().min(1),
  nextPageToken: z.string().nullish(),
})

const withoutRepeats = (ids: string[]): string[] => [...new Set(ids)]

const canHideEmails = (labelIds: string[] | null | undefined): boolean =>
  !labelIds || labelIds.some((id) => SKIPPED_LABELS.includes(id))

export const readHistoryPage = (answer: unknown): HistoryPage | Failure => {
  const page = historyPageSchema.safeParse(answer)
  if (!page.success) return UNKNOWN_GMAIL_ANSWER
  const records = page.data.history ?? []
  const addedEmails = records.flatMap(({ messagesAdded }) => messagesAdded ?? []).map(({ message }) => message)
  const deletedEmails = records.flatMap(({ messagesDeleted }) => messagesDeleted ?? []).map(({ message }) => message)
  const emailsWithOtherLabels = records
    .flatMap(({ labelsAdded, labelsRemoved }) => [...(labelsAdded ?? []), ...(labelsRemoved ?? [])])
    .filter(({ labelIds }) => canHideEmails(labelIds))
    .map(({ message }) => message)
  return {
    outcome: 'read',
    changedIds: withoutRepeats(
      [...addedEmails, ...deletedEmails, ...emailsWithOtherLabels].map(({ threadId }) => threadId),
    ),
    historyId: page.data.historyId,
    nextPageToken: page.data.nextPageToken || null,
  }
}

export const joinChanges = ([first, ...others]: [MailChanges, ...MailChanges[]]): MailChanges => ({
  changedIds: withoutRepeats([first, ...others].flatMap(({ changedIds }) => changedIds)),
  historyId: first.historyId,
})

export const chooseThreadsToRead = (listedIds: string[], changedIds: string[], known: KnownThreads): string[] => {
  const readBefore = [...known.threadIds, ...Object.keys(known.withoutTextOf)]
  const mustRead = [...changedIds, ...known.leftOutIds]
  return listedIds.filter((id) => !readBefore.includes(id) || mustRead.includes(id))
}

export const mergeWithLastFetch = (
  { listedIds, hasMore }: ListedThreads,
  known: KnownThreads,
  read: KnownThreads & Pick<ReadThreads, 'readIds' | 'goneIds'>,
): MergedList => {
  const findSource = (id: string): KnownThreads => (read.readIds.includes(id) ? read : known)
  const keepsSavedEmails = (id: string): boolean =>
    known.threadIds.includes(id) && read.leftOutIds.includes(id) && !read.goneIds.includes(id)
  const leftOutIds = listedIds.filter((id) => findSource(id).leftOutIds.includes(id))
  const withoutTextOf = Object.fromEntries(
    listedIds.flatMap((id): [string, number][] => {
      const count = findSource(id).withoutTextOf[id]
      return count === undefined ? [] : [[id, count]]
    }),
  )
  return {
    threadIds: listedIds.filter((id) => findSource(id).threadIds.includes(id) || keepsSavedEmails(id)),
    hasMore,
    leftOutIds,
    withoutTextOf,
    leftOutCount: leftOutIds.length,
    withoutTextCount: Object.values(withoutTextOf).reduce((sum, count) => sum + count, 0),
  }
}
