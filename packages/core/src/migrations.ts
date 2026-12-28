import type { Failure } from './commandResult.ts'
import { countOf } from './wording.ts'

export type MigrationState = { outcome: 'current' } | { outcome: 'behind'; missingCount: number }

export const FOLDER_NEEDS_NO_MIGRATION =
  'Nothing to do: a database in a folder updates itself when a command of this tool opens it. Only a Postgres server in DATABASE_URL needs this command'

const MIGRATE_FIRST = 'Stop the page and the worker, run vp run migrate once and start them again'

export const compareMigrations = (lastMigration: number | null, known: number[]): MigrationState => {
  const missingCount = known.filter((migration) => lastMigration === null || migration > lastMigration).length
  return missingCount === 0 ? { outcome: 'current' } : { outcome: 'behind', missingCount }
}

export const findOldDatabase = (state: MigrationState | Failure): Failure | null =>
  state.outcome === 'behind'
    ? {
        outcome: 'failed',
        reason: `The database is behind this program by ${countOf(state.missingCount, 'migration')}. ${MIGRATE_FIRST}`,
      }
    : null

export const describeMigrated = (addedCount: number): string =>
  addedCount === 0
    ? 'The database was up to date already'
    : `The database is up to date now. ${countOf(addedCount, 'migration')} ${addedCount === 1 ? 'was' : 'were'} added`
