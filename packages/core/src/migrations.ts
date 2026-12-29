import type { Failure } from './commandResult.ts'
import { countOf } from './wording.ts'

export type MigrationState = { outcome: 'current' } | { outcome: 'ahead' } | { outcome: 'behind'; missingCount: number }

export const FOLDER_NEEDS_NO_MIGRATION =
  'Nothing to do: a database in a folder updates itself when a command of this tool opens it. Only a Postgres server in DATABASE_URL needs this command'

const MIGRATE_FIRST = 'Stop the page and the worker, run vp run migrate once and start them again'

const NEWER_THAN_PROGRAM: Failure = {
  outcome: 'failed',
  reason:
    'The database is newer than this program. Start the newer version of the program, or restore a backup from before the update',
}

export const compareMigrations = (lastMigration: number | null, known: number[]): MigrationState => {
  if (lastMigration !== null && lastMigration > Math.max(...known)) return { outcome: 'ahead' }
  const missingCount = known.filter((migration) => lastMigration === null || migration > lastMigration).length
  return missingCount === 0 ? { outcome: 'current' } : { outcome: 'behind', missingCount }
}

export const refuseNewerDatabase = (state: MigrationState): Failure | null =>
  state.outcome === 'ahead' ? NEWER_THAN_PROGRAM : null

export const refuseOtherDatabase = (state: MigrationState | Failure): Failure | null => {
  if (state.outcome === 'failed' || state.outcome === 'current') return null
  if (state.outcome === 'ahead') return NEWER_THAN_PROGRAM
  const missing = countOf(state.missingCount, 'migration')
  return { outcome: 'failed', reason: `The database is behind this program by ${missing}. ${MIGRATE_FIRST}` }
}

export const describeMigrated = (addedCount: number): string =>
  addedCount === 0
    ? 'The database was up to date already'
    : `The database is up to date now. ${countOf(addedCount, 'migration')} ${addedCount === 1 ? 'was' : 'were'} added`
