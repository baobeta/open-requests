import { parseArgs } from 'node:util'
import { CONTAINER_NEEDS_SERVER, expectServer } from '@open-requests/core/databaseChoice'
import { describeMigrated, FOLDER_NEEDS_NO_MIGRATION } from '@open-requests/core/migrations'
import { migratePostgres } from './openDatabase.ts'
import { readDatabaseChoice } from './openStore.ts'

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const { values: wish } = parseArgs({ options: { 'needs-server': { type: 'boolean', default: false } } })
const written = await readDatabaseChoice(process.env)
const choice = wish['needs-server'] ? expectServer(written, CONTAINER_NEEDS_SERVER) : written
if (choice.outcome === 'failed') stop(choice.reason)
if (choice.kind === 'postgres') {
  const migrated = await migratePostgres(choice.address)
  if (migrated.outcome === 'failed') stop(migrated.reason)
  console.log(describeMigrated(migrated.addedCount))
} else console.log(FOLDER_NEEDS_NO_MIGRATION)
