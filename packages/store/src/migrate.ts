import type { Kysely } from 'kysely'
import { Migrator, type Migration } from 'kysely/migration'
import { createFirstTables } from './migrations/0001_first_tables.ts'
import type { Tables } from './tables.ts'

const MIGRATIONS: Record<string, Migration> = {
  '0001_first_tables': { up: createFirstTables },
}

export const migrate = async (queries: Kysely<Tables>): Promise<void> => {
  const migrator = new Migrator({ db: queries, provider: { getMigrations: async () => MIGRATIONS } })
  const { error } = await migrator.migrateToLatest()
  if (error) throw error
}
