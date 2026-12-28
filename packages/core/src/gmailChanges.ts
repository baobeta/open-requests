import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { UNKNOWN_GMAIL_ANSWER } from './gmailFetch.ts'
import { SKIPPED_LABELS, type ReadThreads } from './gmailThread.ts'

export type MailChanges = { changedIds: string[]; possiblyNewIds: string[]; historyId: string }

export type HistoryPage = { outcome: 'read'; nextPageToken: string | null } & MailChanges

export type KnownThreads = Pick<ReadThreads, 'leftOutIds' | 'withoutTextOf'> & { threadIds: string[] }

export type ListedThreads = { listedIds: string[]; hasMore: boolean }

export type MergedList = KnownThreads & { hasMore: boolean; leftOutCount: number; withoutTextCount: number }

type LabelId = string | null

export const NOTHING_KNOWN: KnownThreads = { threadIds: [], leftOutIds: [], withoutTextOf: {} }

export const NOTHING_READ: ReadThreads = { threads: [], readIds: [], leftOutIds: [], withoutTextOf: {} }

const labelIdsSchema = z.array(z.string()).nullish()

const messageSchema = z.object({ threadId: z.string().min(1), labelIds: labelIdsSchema })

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

const labelsSchema = z.object({
  labels: z.array(z.object({ id: z.string().min(1), name: z.string() })).nullish(),
})

const withoutRepeats = (ids: string[]): string[] => [...new Set(ids)]

const canName = (wantedLabels: LabelId[], labelIds: string[] | null | undefined): boolean =>
  wantedLabels.includes(null) || !labelIds || labelIds.some((id) => wantedLabels.includes(id))

export const readHistoryPage = (answer: unknown, labelId: LabelId): HistoryPage | Failure => {
  const page = historyPageSchema.safeParse(answer)
  if (!page.success) return UNKNOWN_GMAIL_ANSWER
  const records = page.data.history ?? []
  const addedEmails = records.flatMap(({ messagesAdded }) => messagesAdded ?? []).map(({ message }) => message)
  const deletedEmails = records.flatMap(({ messagesDeleted }) => messagesDeleted ?? []).map(({ message }) => message)
  const emailsWithOtherLabels = records
    .flatMap(({ labelsAdded, labelsRemoved }) => [...(labelsAdded ?? []), ...(labelsRemoved ?? [])])
    .filter(({ labelIds }) => canName([labelId, ...SKIPPED_LABELS], labelIds))
    .map(({ message }) => message)
  const possiblyNewEmails = addedEmails.filter(({ labelIds }) => canName([labelId], labelIds))
  const readThreadIds = (emails: { threadId: string }[]): string[] =>
    withoutRepeats(emails.map(({ threadId }) => threadId))
  return {
    outcome: 'read',
    changedIds: readThreadIds([...addedEmails, ...deletedEmails, ...emailsWithOtherLabels]),
    possiblyNewIds: readThreadIds([...possiblyNewEmails, ...emailsWithOtherLabels]),
    historyId: page.data.historyId,
    nextPageToken: page.data.nextPageToken || null,
  }
}

export const joinChanges = ([first, ...others]: [MailChanges, ...MailChanges[]]): MailChanges => ({
  changedIds: withoutRepeats([first, ...others].flatMap(({ changedIds }) => changedIds)),
  possiblyNewIds: withoutRepeats([first, ...others].flatMap(({ possiblyNewIds }) => possiblyNewIds)),
  historyId: first.historyId,
})

export const findLabelId = (answer: unknown, label: string): { outcome: 'found'; labelId: LabelId } | Failure => {
  const read = labelsSchema.safeParse(answer)
  if (!read.success) return UNKNOWN_GMAIL_ANSWER
  const labels = read.data.labels ?? []
  const found =
    labels.find(({ name }) => name === label) ?? labels.find(({ name }) => name.toLowerCase() === label.toLowerCase())
  return { outcome: 'found', labelId: found?.id ?? null }
}

const listReadBefore = ({ threadIds, withoutTextOf }: KnownThreads): string[] => [
  ...threadIds,
  ...Object.keys(withoutTextOf),
]

export const mustAskForList = (
  { changedIds, possiblyNewIds, labelId }: Omit<MailChanges, 'historyId'> & { labelId: LabelId },
  known: KnownThreads & { labelId: LabelId },
): boolean => {
  const readBefore = listReadBefore(known)
  return (
    labelId !== known.labelId ||
    possiblyNewIds.length > 0 ||
    known.leftOutIds.length > 0 ||
    changedIds.some((id) => readBefore.includes(id))
  )
}

export const chooseThreadsToRead = (listedIds: string[], changedIds: string[], known: KnownThreads): string[] => {
  const readBefore = listReadBefore(known)
  return listedIds.filter((id) => !readBefore.includes(id) || changedIds.includes(id))
}

export const addCounts = (list: KnownThreads & { hasMore: boolean }): MergedList => ({
  threadIds: list.threadIds,
  hasMore: list.hasMore,
  leftOutIds: list.leftOutIds,
  withoutTextOf: list.withoutTextOf,
  leftOutCount: list.leftOutIds.length,
  withoutTextCount: Object.values(list.withoutTextOf).reduce((sum, count) => sum + count, 0),
})

export const mergeWithLastFetch = (
  { listedIds, hasMore }: ListedThreads,
  known: KnownThreads,
  read: KnownThreads & Pick<ReadThreads, 'readIds'>,
): MergedList => {
  const findSource = (id: string): KnownThreads => (read.readIds.includes(id) ? read : known)
  return addCounts({
    threadIds: listedIds.filter((id) => findSource(id).threadIds.includes(id)),
    hasMore,
    leftOutIds: listedIds.filter((id) => findSource(id).leftOutIds.includes(id)),
    withoutTextOf: Object.fromEntries(
      listedIds.flatMap((id): [string, number][] => {
        const count = findSource(id).withoutTextOf[id]
        return count === undefined ? [] : [[id, count]]
      }),
    ),
  })
}
