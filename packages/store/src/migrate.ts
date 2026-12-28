import { fileURLToPath } from 'node:url'
import type { MigrationConfig } from 'drizzle-orm/migrator'
import { nameCause } from './errorCause.ts'

const GENERATED_MIGRATIONS: MigrationConfig = {
  migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)),
}
const MOST_TRIES = 5
const ALREADY_DONE_BY_OTHER_PROGRAM = /^(?:23505|42\w{3})$/

export const runMigrations = async (
  migrate: (migrations: MigrationConfig) => Promise<void>,
  triesLeft = MOST_TRIES,
): Promise<void> => {
  try {
    await migrate(GENERATED_MIGRATIONS)
  } catch (error) {
    if (triesLeft <= 1 || !ALREADY_DONE_BY_OTHER_PROGRAM.test(nameCause(error))) throw error
    await runMigrations(migrate, triesLeft - 1)
  }
}
