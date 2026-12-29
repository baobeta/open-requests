import { access, chmod, mkdir } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { drizzle as connectToServer } from 'drizzle-orm/node-postgres'
import { migrate as migrateServer } from 'drizzle-orm/node-postgres/migrator'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { drizzle as connectToFolder } from 'drizzle-orm/pglite'
import { migrate as migrateFolder } from 'drizzle-orm/pglite/migrator'
import { Pool } from 'pg'
import type { Failure } from '@open-requests/core/commandResult'
import type { DatabaseChoice } from '@open-requests/core/databaseChoice'
import { refuseOtherDatabase, type MigrationState } from '@open-requests/core/migrations'
import {
  describeBlockedLock,
  describeBusyDatabase,
  describeFailedMigration,
  describeUnopenedDatabase,
} from '@open-requests/core/storeFailure'
import { nameCause } from './errorCause.ts'
import { takeLock } from './fileLock.ts'
import { GENERATED_MIGRATIONS, migrateAlone, migrateUnlessNewer, readMigrationState, type Migrated } from './migrate.ts'

export const DATABASE_FOLDER = fileURLToPath(new URL('../../../data/database', import.meta.url))

const ONLY_OWNER_MAY_OPEN = 0o700
const FILE_OF_EVERY_DATABASE = 'PG_VERSION'
const LONGEST_WAIT_FOR_OTHERS_IN_MILLISECONDS = 30_000
const LONGEST_WAIT_FOR_SERVER_IN_MILLISECONDS = 10_000
const LONGEST_WAIT_FOR_ANSWER_IN_MILLISECONDS = 30_000
const LONGEST_MIGRATION_IN_MILLISECONDS = 600_000
const CURRENT: MigrationState = { outcome: 'current' }

export type Queries = PgDatabase<PgQueryResultHKT>

type LentConnection<Asked extends Queries = Queries> = {
  queries: Asked
  release: (problem?: unknown) => Promise<void>
}

type Connections = {
  borrow: () => Promise<LentConnection>
  prepare: (queries: Queries) => Promise<MigrationState>
  close: () => Promise<void>
}

export type OpenedDatabase = LentConnection & { outcome: 'opened' }

export type Database = {
  isFolder: boolean
  exists: () => Promise<boolean | Failure>
  open: () => Promise<OpenedDatabase | Failure>
  readState: () => Promise<MigrationState | Failure>
  close: () => Promise<void>
}

export const useAndRelease = async <Asked extends Queries, Answer>(
  { queries, release }: LentConnection<Asked>,
  use: (queries: Asked) => Promise<Answer>,
): Promise<Answer> => {
  let problem: unknown
  try {
    return await use(queries)
  } catch (error) {
    problem = error
    throw error
  } finally {
    await release(problem)
  }
}

const keepOpen = ({ borrow, prepare, close }: Connections): Database => {
  let preparation: Promise<MigrationState | Failure> | null = null
  const readState = async (): Promise<MigrationState | Failure> => {
    try {
      return await useAndRelease(await borrow(), prepare)
    } catch (error) {
      return describeUnopenedDatabase(nameCause(error))
    }
  }
  const readStateUntilCurrent = async (): Promise<MigrationState | Failure> => {
    const state = await readState()
    if (state.outcome !== 'current') preparation = null
    return state
  }
  const findProblem = async (): Promise<Failure | null> => {
    preparation ??= readStateUntilCurrent()
    const state = await preparation
    return state.outcome === 'failed' ? state : refuseOtherDatabase(state)
  }
  return {
    isFolder: false,
    exists: async () => true,
    open: async () => {
      const problem = await findProblem()
      if (problem !== null) return problem
      try {
        return { outcome: 'opened', ...(await borrow()) }
      } catch (error) {
        return describeUnopenedDatabase(nameCause(error))
      }
    },
    readState,
    close,
  }
}

const connectToPostgres = (address: string, longestWaitForAnswer: number) => {
  const pool = new Pool({
    connectionString: address,
    connectionTimeoutMillis: LONGEST_WAIT_FOR_SERVER_IN_MILLISECONDS,
    query_timeout: longestWaitForAnswer,
    keepAlive: true,
    allowExitOnIdle: true,
  })
  const continueWithoutLostConnection = (): void => {}
  pool.on('error', continueWithoutLostConnection)
  pool.on('connect', (client) => client.on('error', continueWithoutLostConnection))
  return {
    borrow: async () => {
      const client = await pool.connect()
      return {
        queries: connectToServer(client),
        release: async (problem?: unknown) => client.release(problem !== undefined),
      }
    },
    close: () => pool.end(),
  }
}

export const migratePostgres = async (address: string): Promise<Migrated | Failure> => {
  const { borrow, close } = connectToPostgres(address, LONGEST_MIGRATION_IN_MILLISECONDS)
  try {
    return await useAndRelease(await borrow(), (queries) =>
      migrateAlone(queries, () => migrateServer(queries, GENERATED_MIGRATIONS)),
    )
  } catch (error) {
    return describeFailedMigration(nameCause(error))
  } finally {
    await close()
  }
}

const connectInProcess = (folder?: string) => {
  const client = new PGlite(folder)
  const queries = connectToFolder(client)
  return {
    queries,
    migrate: () => migrateFolder(queries, GENERATED_MIGRATIONS),
    close: () => client.close(),
  }
}

export const openInMemoryDatabase = (): Database => {
  const { queries, migrate, close } = connectInProcess()
  return keepOpen({
    borrow: async () => ({ queries, release: async () => {} }),
    prepare: async () => {
      await migrate()
      return CURRENT
    },
    close,
  })
}

const openFolderAlone = async (folder: string, longestWait: number): Promise<OpenedDatabase | Failure> => {
  const lockPath = `${folder}.lock`
  await mkdir(dirname(folder), { recursive: true, mode: ONLY_OWNER_MAY_OPEN })
  const lock = await takeLock(lockPath, longestWait)
  if (lock.outcome === 'busy') return describeBusyDatabase(basename(lockPath))
  if (lock.outcome === 'not-a-lock-file') return describeBlockedLock(basename(lockPath))
  try {
    await mkdir(folder, { recursive: true, mode: ONLY_OWNER_MAY_OPEN })
    await chmod(folder, ONLY_OWNER_MAY_OPEN)
    const { queries, migrate, close } = connectInProcess(folder)
    const release = async (): Promise<void> => {
      try {
        await close()
      } finally {
        await lock.release()
      }
    }
    try {
      const migrated = await migrateUnlessNewer(queries, migrate)
      if (migrated.outcome === 'migrated') return { outcome: 'opened', queries, release }
      await release()
      return migrated
    } catch (error) {
      await close()
      throw error
    }
  } catch (error) {
    await lock.release()
    throw error
  }
}

const openFolder = (folder: string, longestWait: number): Database => {
  let userCount = 0
  let shared: Promise<OpenedDatabase | Failure> | null = null
  const release = async (): Promise<void> => {
    userCount -= 1
    if (userCount > 0) return
    const unused = shared
    shared = null
    const finished = await unused
    if (finished?.outcome === 'opened') await finished.release()
  }
  const exists = async (): Promise<boolean | Failure> => {
    try {
      await access(join(folder, FILE_OF_EVERY_DATABASE))
      return true
    } catch (error) {
      const cause = nameCause(error)
      return cause === 'ENOENT' ? false : describeUnopenedDatabase(cause)
    }
  }
  const open = async (): Promise<OpenedDatabase | Failure> => {
    userCount += 1
    shared ??= openFolderAlone(folder, longestWait).catch((error: unknown) =>
      describeUnopenedDatabase(nameCause(error)),
    )
    const opened = await shared
    if (opened.outcome === 'opened') return { ...opened, release }
    await release()
    return opened
  }
  return {
    isFolder: true,
    exists,
    open,
    readState: async () => {
      const found = await exists()
      if (found === false) return CURRENT
      if (found !== true) return found
      const opened = await open()
      if (opened.outcome === 'failed') return opened
      return useAndRelease(opened, readMigrationState).catch((error: unknown) =>
        describeUnopenedDatabase(nameCause(error)),
      )
    },
    close: async () => {},
  }
}

export const openDatabase = (
  choice: DatabaseChoice,
  {
    longestWaitForOthers = LONGEST_WAIT_FOR_OTHERS_IN_MILLISECONDS,
    longestWaitForAnswer = LONGEST_WAIT_FOR_ANSWER_IN_MILLISECONDS,
  } = {},
): Database => {
  switch (choice.kind) {
    case 'postgres':
      return keepOpen({ ...connectToPostgres(choice.address, longestWaitForAnswer), prepare: readMigrationState })
    case 'other-folder':
      return openFolder(resolve(fileURLToPath(choice.address)), longestWaitForOthers)
    case 'data-folder':
      return openFolder(DATABASE_FOLDER, longestWaitForOthers)
  }
}
