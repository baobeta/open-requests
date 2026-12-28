import type { Kysely, Transaction } from 'kysely'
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
import type { Database, OpenedDatabase } from './openDatabase.ts'
import type { Store } from './store.ts'
import type { Tables } from './tables.ts'
import { hashQuestion, hashThread } from './hashes.ts'

const MARK_COLUMNS = [
  'question_id as questionId',
  'kind',
  'waiting_on as waitingOn',
  'version',
  'changed_at as changedAt',
] as const

const byId = (first: Thread, second: Thread): number => Number(first.id > second.id) - Number(first.id < second.id)

const writeMark = ({ mark, version, changedAt }: SavedMark) => {
  const { kind, waitingOn } = writeMarkColumns(mark)
  return { kind, waiting_on: waitingOn, version, changed_at: changedAt }
}

const writeDraft = (draft: Draft, savedAt: string) => ({
  question_key: hashQuestion(draft.requestId),
  question_id: draft.requestId,
  content: JSON.stringify(draft),
  saved_at: savedAt,
})

const useAndRelease = async <Answer>(
  { queries, release }: OpenedDatabase,
  use: (queries: Kysely<Tables>) => Promise<Answer>,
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
    use: (queries: Kysely<Tables>) => Promise<Answer>,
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
    select: (queries: Kysely<Tables>) => Promise<Row[]>,
  ): Promise<Entries | Failure> => {
    const exists = await database.exists()
    if (exists === false) return readEntries([])
    return exists === true ? ask(table, async (queries) => readEntries(await select(queries))) : exists
  }

  const changeLockedMark = async (
    transaction: Transaction<Tables>,
    change: MarkChange,
  ): Promise<MarkOutcome | Failure> => {
    const key = { mailbox_id: mailboxId, question_key: hashQuestion(change.questionId) }
    await transaction
      .insertInto('mark')
      .values({ ...key, question_id: change.questionId, ...writeMark(NEVER_MARKED) })
      .onConflict((conflict) => conflict.columns(['mailbox_id', 'question_key']).doNothing())
      .execute()
    const rows = await transaction
      .selectFrom('mark')
      .select(MARK_COLUMNS)
      .where((mark) => mark.and(key))
      .forUpdate()
      .execute()
    const read = readMarkRows(rows)
    if (read.outcome === 'failed') return read
    const decision = decideMarkChange(read.marks[change.questionId] ?? NEVER_MARKED, change)
    if (decision.outcome === 'saved') {
      await transaction
        .updateTable('mark')
        .set(writeMark(decision.saved))
        .where((mark) => mark.and(key))
        .execute()
    }
    return decision
  }

  const selectThreads = (queries: Kysely<Tables>) =>
    queries
      .selectFrom('thread')
      .select(['content as thread', 'content_hash as contentHash', 'fetched_at as fetchedAt'])
      .where('mailbox_id', '=', mailboxId)

  return {
    saveThreads: (threads, fetchedAt) =>
      ask('thread', (queries) =>
        queries.transaction().execute(async (transaction) => {
          const hashedThreads = threads.toSorted(byId).map((thread) => ({ thread, contentHash: hashThread(thread) }))
          const storedRows = await selectThreads(transaction).execute()
          for (const { thread, contentHash } of chooseThreadsToSave(hashedThreads, storedRows)) {
            const entry = { content_hash: contentHash, content: JSON.stringify(thread), fetched_at: fetchedAt }
            await transaction
              .insertInto('thread')
              .values({ mailbox_id: mailboxId, thread_id: thread.id, ...entry })
              .onConflict((conflict) => conflict.columns(['mailbox_id', 'thread_id']).doUpdateSet(entry))
              .execute()
          }
          return { outcome: 'saved' }
        }),
      ),
    readThreads: () =>
      readTable(
        'thread',
        (rows) => ({ outcome: 'read', threads: readThreadRows(rows) }),
        (queries) => selectThreads(queries).orderBy('thread_id').execute(),
      ),
    readChecks: (finder) =>
      readTable(
        'thread_check',
        (rows) => ({ outcome: 'read', checks: readCheckRows(rows) }),
        (queries) =>
          queries
            .selectFrom('thread_check')
            .select([
              'thread_id as threadId',
              'finder',
              'content_hash as contentHash',
              'result',
              'checked_at as checkedAt',
            ])
            .where('mailbox_id', '=', mailboxId)
            .where('finder', '=', finder)
            .execute(),
      ),
    saveCheck: ({ threadId, finder, contentHash, result, checkedAt }) =>
      ask('thread_check', async (queries) => {
        const entry = { content_hash: contentHash, result: JSON.stringify(result), checked_at: checkedAt }
        await queries
          .insertInto('thread_check')
          .values({ mailbox_id: mailboxId, thread_id: threadId, finder, ...entry })
          .onConflict((conflict) => conflict.columns(['mailbox_id', 'thread_id', 'finder']).doUpdateSet(entry))
          .execute()
        return { outcome: 'saved' }
      }),
    readDrafts: async () => {
      const read = await readTable('draft', readDraftRows, async (queries) => {
        const rows = await queries
          .selectFrom('draft')
          .select('content')
          .where('mailbox_id', '=', mailboxId)
          .orderBy('saved_at')
          .orderBy('question_id')
          .execute()
        return rows.map(({ content }) => content)
      })
      return read.outcome === 'failed' ? { outcome: 'broken', reason: read.reason } : read
    },
    saveDraft: (draft, savedAt) =>
      ask('draft', async (queries) => {
        const entry = writeDraft(draft, savedAt)
        await queries
          .insertInto('draft')
          .values({ mailbox_id: mailboxId, ...entry })
          .onConflict((conflict) => conflict.columns(['mailbox_id', 'question_key']).doUpdateSet(entry))
          .execute()
        return { outcome: 'saved' }
      }),
    addMissingDrafts: (drafts, savedAt) =>
      ask('draft', (queries) =>
        queries.transaction().execute(async (transaction) => {
          const added = []
          for (const draft of drafts) {
            const rows = await transaction
              .insertInto('draft')
              .values({ mailbox_id: mailboxId, ...writeDraft(draft, savedAt) })
              .onConflict((conflict) => conflict.columns(['mailbox_id', 'question_key']).doNothing())
              .returning('question_key')
              .execute()
            added.push(...rows)
          }
          return { outcome: 'saved', addedCount: added.length }
        }),
      ),
    readMarks: () =>
      readTable('mark', readMarkRows, (queries) =>
        queries
          .selectFrom('mark')
          .select(MARK_COLUMNS)
          .where('mailbox_id', '=', mailboxId)
          .where('version', '>', NEVER_MARKED.version)
          .execute(),
      ),
    changeMark: async (wanted) => {
      const completed = completeChange(wanted)
      if (completed.outcome === 'failed') return completed
      const { change } = completed
      return ask('mark', (queries) =>
        queries.transaction().execute((transaction) => changeLockedMark(transaction, change)),
      )
    },
    close: () => database.close(),
  }
}
