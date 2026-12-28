import { and, eq, gt, ne, or, sql } from 'drizzle-orm'
import type { Failure } from '@open-requests/core/commandResult'
import type { Draft } from '@open-requests/core/draft'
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
import { NO_CONNECTION } from '@open-requests/core/people'
import { readDraftRows } from '@open-requests/core/savedDrafts'
import type { TableName } from '@open-requests/core/storeFailure'
import { readCheckRows, readThreadRows } from '@open-requests/core/threadChecks'
import { createTableQueries } from './askTable.ts'
import type { Database, Queries } from './openDatabase.ts'
import { keepOwner, selectThreads, writeThreads } from './mailboxRows.ts'
import type { Store } from './store.ts'
import { draft, mark, thread, threadCheck } from './tables.ts'
import { hashQuestion } from './hashes.ts'

const MARK_COLUMNS = {
  questionId: mark.questionId,
  kind: mark.kind,
  waitingOn: mark.waitingOn,
  version: mark.version,
  changedAt: mark.changedAt,
}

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

export const createStore = (database: Database, mailboxId: string, ownerId: string | null = null): Store => {
  const { ask, readTable } = createTableQueries(database)

  const changeTable = <Answer>(
    table: TableName,
    use: (transaction: Queries) => Promise<Answer>,
  ): Promise<Answer | Failure> =>
    ask<Answer | Failure>(table, (queries) =>
      queries.transaction(async (transaction) =>
        ownerId === null || (await keepOwner(transaction, ownerId)) ? use(transaction) : NO_CONNECTION,
      ),
    )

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

  return {
    saveThreads: (threads, fetchedAt) =>
      changeTable('thread', async (transaction) => {
        await writeThreads(transaction, mailboxId, threads, fetchedAt)
        return { outcome: 'saved' }
      }),
    readThreads: () =>
      readTable(
        'thread',
        (rows) => ({ outcome: 'read', threads: readThreadRows(rows) }),
        async (queries) => selectThreads(queries, mailboxId).orderBy(thread.threadId),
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
      changeTable('thread_check', async (queries) => {
        const entry = { contentHash, result, checkedAt: new Date(checkedAt) }
        const holdsNoGoodAnswerToTheseEmails = or(
          ne(threadCheck.contentHash, contentHash),
          sql`${threadCheck.result} ->> 'outcome' is distinct from 'checked'`,
        )
        await queries
          .insert(threadCheck)
          .values({ mailboxId, threadId, finder, ...entry })
          .onConflictDoUpdate({
            target: [threadCheck.mailboxId, threadCheck.threadId, threadCheck.finder],
            set: entry,
            ...(result.outcome === 'failed' && { setWhere: holdsNoGoodAnswerToTheseEmails }),
          })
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
      changeTable('draft', async (queries) => {
        const entry = writeDraft(content, savedAt)
        await queries
          .insert(draft)
          .values({ mailboxId, ...entry })
          .onConflictDoUpdate({ target: [draft.mailboxId, draft.questionKey], set: entry })
        return { outcome: 'saved' }
      }),
    addMissingDrafts: (drafts, savedAt) =>
      changeTable('draft', async (transaction) => {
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
      return changeTable('mark', (transaction) => changeLockedMark(transaction, completed.change))
    },
    close: () => database.close(),
  }
}
