import { and, eq, gt } from 'drizzle-orm'
import type { Failure } from '@open-requests/core/commandResult'
import type { Draft } from '@open-requests/core/draft'
import type { Thread } from '@open-requests/core/mail'
import {
  completeChange,
  decideMarkChange,
  NEVER_MARKED,
  readMarkRows,
  writeMarkColumns,
  type MarkChange,
  type MarkOutcome,
  type SavedMark,
} from '@open-requests/core/markChange'
import { readDraftRows } from '@open-requests/core/savedDrafts'
import { describeTableFailure, type TableName } from '@open-requests/core/storeFailure'
import { chooseThreadsToSave, readCheckRows, readThreadRows } from '@open-requests/core/threadChecks'
import { nameCause } from './errorCause.ts'
import type { Database, OpenedDatabase, Queries } from './openDatabase.ts'
import type { Store } from './store.ts'
import { draft, mark, thread, threadCheck } from './tables.ts'
import { hashQuestion, hashThread } from './hashes.ts'

const MARK_COLUMNS = {
  questionId: mark.questionId,
  kind: mark.kind,
  waitingOn: mark.waitingOn,
  version: mark.version,
  changedAt: mark.changedAt,
}

const byId = (first: Thread, second: Thread): number => Number(first.id > second.id) - Number(first.id < second.id)

const writeMark = ({ mark, version, changedAt }: SavedMark) => ({
  ...writeMarkColumns(mark),
  version,
  changedAt: new Date(changedAt),
})

const writeDraft = (content: Draft, savedAt: string) => ({
  questionKey: hashQuestion(content.requestId),
  questionId: content.requestId,
  content,
  savedAt: new Date(savedAt),
})

const useAndRelease = async <Answer>(
  { queries, release }: OpenedDatabase,
  use: (queries: Queries) => Promise<Answer>,
): Promise<Answer> => {
  try {
    return await use(queries)
  } finally {
    await release()
  }
}

export const createStore = (database: Database, mailboxId: string): Store => {
  const ask = async <Answer>(
    table: TableName,
    use: (queries: Queries) => Promise<Answer>,
  ): Promise<Answer | Failure> => {
    const opened = await database.open()
    if (opened.outcome === 'failed') return opened
    try {
      return await useAndRelease(opened, use)
    } catch (error) {
      return describeTableFailure(table, nameCause(error))
    }
  }

  const readTable = async <Row, Entries>(
    table: TableName,
    readEntries: (rows: Row[]) => Entries,
    select: (queries: Queries) => Promise<Row[]>,
  ): Promise<Entries | Failure> => {
    const exists = await database.exists()
    if (exists === false) return readEntries([])
    return exists === true ? ask(table, async (queries) => readEntries(await select(queries))) : exists
  }

  const changeLockedMark = async (transaction: Queries, change: MarkChange): Promise<MarkOutcome | Failure> => {
    const questionKey = hashQuestion(change.questionId)
    const isWantedMark = and(eq(mark.mailboxId, mailboxId), eq(mark.questionKey, questionKey))
    await transaction
      .insert(mark)
      .values({ mailboxId, questionKey, questionId: change.questionId, ...writeMark(NEVER_MARKED) })
      .onConflictDoNothing({ target: [mark.mailboxId, mark.questionKey] })
    const rows = await transaction.select(MARK_COLUMNS).from(mark).where(isWantedMark).for('update')
    const read = readMarkRows(rows)
    if (read.outcome === 'failed') return read
    const decision = decideMarkChange(read.marks[change.questionId] ?? NEVER_MARKED, change)
    if (decision.outcome === 'saved') {
      await transaction.update(mark).set(writeMark(decision.saved)).where(isWantedMark)
    }
    return decision
  }

  const selectThreads = (queries: Queries) =>
    queries
      .select({ thread: thread.content, contentHash: thread.contentHash, fetchedAt: thread.fetchedAt })
      .from(thread)
      .where(eq(thread.mailboxId, mailboxId))

  return {
    saveThreads: (threads, fetchedAt) =>
      ask('thread', (queries) =>
        queries.transaction(async (transaction) => {
          const hashedThreads = threads
            .toSorted(byId)
            .map((content) => ({ thread: content, contentHash: hashThread(content) }))
          const storedRows = await selectThreads(transaction)
          for (const { thread: content, contentHash } of chooseThreadsToSave(hashedThreads, storedRows)) {
            const entry = { contentHash, content, fetchedAt: new Date(fetchedAt) }
            await transaction
              .insert(thread)
              .values({ mailboxId, threadId: content.id, ...entry })
              .onConflictDoUpdate({ target: [thread.mailboxId, thread.threadId], set: entry })
          }
          return { outcome: 'saved' }
        }),
      ),
    readThreads: () =>
      readTable(
        'thread',
        (rows) => ({ outcome: 'read', threads: readThreadRows(rows) }),
        async (queries) => selectThreads(queries).orderBy(thread.threadId),
      ),
    readChecks: (finder) =>
      readTable(
        'thread_check',
        (rows) => ({ outcome: 'read', checks: readCheckRows(rows) }),
        async (queries) =>
          queries
            .select({
              threadId: threadCheck.threadId,
              finder: threadCheck.finder,
              contentHash: threadCheck.contentHash,
              result: threadCheck.result,
              checkedAt: threadCheck.checkedAt,
            })
            .from(threadCheck)
            .where(and(eq(threadCheck.mailboxId, mailboxId), eq(threadCheck.finder, finder))),
      ),
    saveCheck: ({ threadId, finder, contentHash, result, checkedAt }) =>
      ask('thread_check', async (queries) => {
        const entry = { contentHash, result, checkedAt: new Date(checkedAt) }
        await queries
          .insert(threadCheck)
          .values({ mailboxId, threadId, finder, ...entry })
          .onConflictDoUpdate({ target: [threadCheck.mailboxId, threadCheck.threadId, threadCheck.finder], set: entry })
        return { outcome: 'saved' }
      }),
    readDrafts: async () => {
      const read = await readTable('draft', readDraftRows, async (queries) => {
        const rows = await queries
          .select({ content: draft.content })
          .from(draft)
          .where(eq(draft.mailboxId, mailboxId))
          .orderBy(draft.savedAt, draft.questionId)
        return rows.map(({ content }) => content)
      })
      return read.outcome === 'failed' ? { outcome: 'broken', reason: read.reason } : read
    },
    saveDraft: (content, savedAt) =>
      ask('draft', async (queries) => {
        const entry = writeDraft(content, savedAt)
        await queries
          .insert(draft)
          .values({ mailboxId, ...entry })
          .onConflictDoUpdate({ target: [draft.mailboxId, draft.questionKey], set: entry })
        return { outcome: 'saved' }
      }),
    addMissingDrafts: (drafts, savedAt) =>
      ask('draft', (queries) =>
        queries.transaction(async (transaction) => {
          const added = []
          for (const content of drafts) {
            const rows = await transaction
              .insert(draft)
              .values({ mailboxId, ...writeDraft(content, savedAt) })
              .onConflictDoNothing({ target: [draft.mailboxId, draft.questionKey] })
              .returning({ questionKey: draft.questionKey })
            added.push(...rows)
          }
          return { outcome: 'saved', addedCount: added.length }
        }),
      ),
    readMarks: () =>
      readTable('mark', readMarkRows, async (queries) =>
        queries
          .select(MARK_COLUMNS)
          .from(mark)
          .where(and(eq(mark.mailboxId, mailboxId), gt(mark.version, NEVER_MARKED.version))),
      ),
    changeMark: async (wanted) => {
      const completed = completeChange(wanted)
      if (completed.outcome === 'failed') return completed
      const { change } = completed
      return ask('mark', (queries) => queries.transaction((transaction) => changeLockedMark(transaction, change)))
    },
    close: () => database.close(),
  }
}
