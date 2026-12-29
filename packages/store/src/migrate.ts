import { fileURLToPath } from 'node:url'
import { max, sql } from 'drizzle-orm'
import { readMigrationFiles, type MigrationConfig } from 'drizzle-orm/migrator'
import { bigint, pgSchema } from 'drizzle-orm/pg-core'
import type { Failure } from '@open-requests/core/commandResult'
import { compareMigrations, refuseNewerDatabase, type MigrationState } from '@open-requests/core/migrations'
import { nameCause } from './errorCause.ts'
import type { Queries } from './openDatabase.ts'

export const GENERATED_MIGRATIONS: MigrationConfig = {
  migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)),
}

const TABLE_IS_MISSING = '42P01'
const ONE_PROGRAM_MIGRATES = 726_300

const addedMigration = pgSchema('drizzle').table('__drizzle_migrations', {
  createdAt: bigint('created_at', { mode: 'number' }),
})

export const listKnownMigrations = (): number[] =>
  readMigrationFiles(GENERATED_MIGRATIONS).map(({ folderMillis }) => folderMillis)

const readLastMigration = async (queries: Queries): Promise<number | null> => {
  try {
    const [found] = await queries.select({ last: max(addedMigration.createdAt) }).from(addedMigration)
    return found?.last ?? null
  } catch (error) {
    if (nameCause(error) === TABLE_IS_MISSING) return null
    throw error
  }
}

export const readMigrationState = async (queries: Queries): Promise<MigrationState> =>
  compareMigrations(await readLastMigration(queries), listKnownMigrations())

export type Migrated = { outcome: 'migrated'; addedCount: number }

export const migrateUnlessNewer = async (
  queries: Queries,
  migrate: () => Promise<void>,
): Promise<Migrated | Failure> => {
  const state = await readMigrationState(queries)
  const refusal = refuseNewerDatabase(state)
  if (refusal !== null) return refusal
  if (state.outcome === 'behind') await migrate()
  return { outcome: 'migrated', addedCount: state.outcome === 'behind' ? state.missingCount : 0 }
}

export const migrateAlone = async (queries: Queries, migrate: () => Promise<void>): Promise<Migrated | Failure> => {
  await queries.execute(sql`select pg_advisory_lock(${ONE_PROGRAM_MIGRATES})`)
  const migrated = await migrateUnlessNewer(queries, migrate)
  await queries.execute(sql`select pg_advisory_unlock(${ONE_PROGRAM_MIGRATES})`)
  return migrated
}
