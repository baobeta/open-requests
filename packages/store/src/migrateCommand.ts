import { describeMigrated, FOLDER_NEEDS_NO_MIGRATION } from '@open-requests/core/migrations'
import { migratePostgres } from './openDatabase.ts'
import { readDatabaseChoice } from './openStore.ts'

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const choice = await readDatabaseChoice(process.env)
if (choice.outcome === 'failed') stop(choice.reason)
if (choice.kind === 'postgres') {
  const migrated = await migratePostgres(choice.address)
  if (migrated.outcome === 'failed') stop(migrated.reason)
  console.log(describeMigrated(migrated.addedCount))
} else console.log(FOLDER_NEEDS_NO_MIGRATION)
