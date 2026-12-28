import type { Kysely, Transaction } from 'kysely'
import type { Failure } from '@open-requests/core/commandResult'
import {
  decideMarkChange,
  findMarkProblem,
  NEVER_MARKED,
  readMarkRows,
  writeMarkColumns,
  type MarkChange,
  type MarkOutcome,
  type SavedMark,
} from '@open-requests/core/markChange'
import { describeTableFailure, type TableName } from '@open-requests/core/storeFailure'
import { nameCause } from './errorCause.ts'
import type { Database, OpenedDatabase } from './openDatabase.ts'
import type { Store } from './store.ts'
import type { Tables } from './tables.ts'

const MARK_COLUMNS = [
  'question_id as questionId',
  'kind',
  'waiting_on as waitingOn',
  'version',
  'changed_at as changedAt',
] as const

const writeMark = ({ mark, version, changedAt }: SavedMark) => {
  const { kind, waitingOn } = writeMarkColumns(mark)
  return { kind, waiting_on: waitingOn, version, changed_at: changedAt }
}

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

  const changeLockedMark = async (
    transaction: Transaction<Tables>,
    change: MarkChange,
  ): Promise<MarkOutcome | Failure> => {
    const key = { mailbox_id: mailboxId, question_id: change.questionId }
    await transaction
      .insertInto('mark')
      .values({ ...key, ...writeMark(NEVER_MARKED) })
      .onConflict((conflict) => conflict.columns(['mailbox_id', 'question_id']).doNothing())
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

  return {
    readMarks: async () => {
      if (!(await database.exists())) return readMarkRows([])
      return ask('mark', async (queries) =>
        readMarkRows(
          await queries
            .selectFrom('mark')
            .select(MARK_COLUMNS)
            .where('mailbox_id', '=', mailboxId)
            .where('version', '>', NEVER_MARKED.version)
            .execute(),
        ),
      )
    },
    changeMark: async (change) =>
      findMarkProblem(change.mark) ??
      ask('mark', (queries) => queries.transaction().execute((transaction) => changeLockedMark(transaction, change))),
    close: () => database.close(),
  }
}
