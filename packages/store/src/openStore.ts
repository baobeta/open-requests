import type { Failure } from '@open-requests/core/commandResult'
import { chooseDatabase } from '@open-requests/core/databaseChoice'
import type { MailboxKind } from '@open-requests/core/mailboxChoice'
import { describeUnopenedDatabase } from '@open-requests/core/storeFailure'
import { nameCause } from './errorCause.ts'
import { openDatabase, type Database } from './openDatabase.ts'
import { createJobs } from './postgresJobs.ts'
import { createPeople } from './postgresPeople.ts'
import { createStore } from './postgresStore.ts'

const useDatabase = <Opened>(
  environment: Record<string, string | undefined>,
  use: (database: Database) => { outcome: 'opened' } & Opened,
): ({ outcome: 'opened' } & Opened) | Failure => {
  const choice = chooseDatabase(environment)
  if (choice.outcome === 'failed') return choice
  try {
    return use(openDatabase(choice))
  } catch (error) {
    return describeUnopenedDatabase(nameCause(error))
  }
}

export const openStore = (environment: Record<string, string | undefined>, mailbox: MailboxKind) =>
  useDatabase(environment, (database) => ({
    outcome: 'opened',
    isFolder: database.isFolder,
    readState: database.readState,
    store: createStore(database, mailbox),
    close: database.close,
  }))

export const openPeople = (environment: Record<string, string | undefined>) =>
  useDatabase(environment, (database) => ({
    outcome: 'opened',
    isFolder: database.isFolder,
    readState: database.readState,
    people: createPeople(database),
    jobs: createJobs(database),
  }))
