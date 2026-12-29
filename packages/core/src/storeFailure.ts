import type { Failure } from './commandResult.ts'
import { countOf } from './wording.ts'

export type TableName =
  | 'thread'
  | 'thread_check'
  | 'draft'
  | 'mark'
  | 'person'
  | 'gmail_connection'
  | 'session'
  | 'sign_in_attempt'
  | 'job'
  | 'worker_sign'
  | 'spending'
  | 'spending_of_everybody'

const failed = (reason: string): Failure => ({ outcome: 'failed', reason })

export const describeTableFailure = (table: TableName, cause: string): Failure =>
  failed(`The database refused to read or write the table ${table} (${cause})`)

export const describeBrokenRows = (table: TableName, count: number): Failure =>
  failed(`The table ${table} has ${countOf(count, 'entry', 'entries')} that cannot be read`)

export const TOKEN_NOT_OPENED: Failure = failed(
  'The saved sign-in at Google could not be opened, perhaps because TOKEN_KEY was changed. Sign in again',
)

export const describeUnopenedDatabase = (cause: string): Failure =>
  failed(`The database could not be opened (${cause})`)

export const describeFailedMigration = (cause: string): Failure =>
  failed(`The database could not be migrated (${cause}). A half-done migration is undone, so the command can run again`)

export const nameRemovalFile = (lockName: string): string => `${lockName}.removal`

export const describeBusyDatabase = (lockName: string): Failure =>
  failed(
    `Another program is using the database at this moment. Try again in a few seconds. If this does not help, stop all commands of this tool and remove the files ${lockName} and ${nameRemovalFile(lockName)} next to the folder of the database, if they are there`,
  )

export const describeBlockedLock = (lockName: string): Failure =>
  failed(
    `The database could not be opened, because ${lockName} next to the folder of the database is not a file of this tool. Move it away or remove it, then try again`,
  )
