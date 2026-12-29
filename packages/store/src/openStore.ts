import type { Failure } from '@open-requests/core/commandResult'
import { chooseDatabase, type DatabaseChoice } from '@open-requests/core/databaseChoice'
import type { MailboxKind } from '@open-requests/core/mailboxChoice'
import { fillInSecrets, type Environment } from '@open-requests/core/secretFiles'
import { describeUnopenedDatabase } from '@open-requests/core/storeFailure'
import { nameCause } from './errorCause.ts'
import { openDatabase, type Database } from './openDatabase.ts'
import { createJobs } from './postgresJobs.ts'
import { createPeople } from './postgresPeople.ts'
import { createStore } from './postgresStore.ts'
import { readSecretFiles } from './readSecretFiles.ts'

export const readDatabaseChoice = async (environment: Environment): Promise<DatabaseChoice | Failure> => {
  const files = await readSecretFiles(environment, ['DATABASE_URL'])
  const filled = fillInSecrets(environment, files, ['DATABASE_URL'])
  const [problem] = filled.problems
  return problem ? { outcome: 'failed', reason: problem.text } : chooseDatabase(filled.environment)
}

const useDatabase = async <Opened>(
  environment: Environment,
  use: (database: Database) => { outcome: 'opened' } & Opened,
): Promise<({ outcome: 'opened' } & Opened) | Failure> => {
  const choice = await readDatabaseChoice(environment)
  if (choice.outcome === 'failed') return choice
  try {
    return use(openDatabase(choice))
  } catch (error) {
    return describeUnopenedDatabase(nameCause(error))
  }
}

export const openStore = (environment: Environment, mailbox: MailboxKind) =>
  useDatabase(environment, (database) => ({
    outcome: 'opened',
    isFolder: database.isFolder,
    readState: database.readState,
    store: createStore(database, mailbox),
    close: database.close,
  }))

export const openPeople = (environment: Environment) =>
  useDatabase(environment, (database) => ({
    outcome: 'opened',
    isFolder: database.isFolder,
    readState: database.readState,
    people: createPeople(database),
    jobs: createJobs(database),
  }))
