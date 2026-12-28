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
import { describeBlockedLock, describeBusyDatabase, describeUnopenedDatabase } from '@open-requests/core/storeFailure'
import { nameCause } from './errorCause.ts'
import { takeLock } from './fileLock.ts'
import { runMigrations } from './migrate.ts'

export const DATABASE_FOLDER = fileURLToPath(new URL('../../../data/database', import.meta.url))

const ONLY_OWNER_MAY_OPEN = 0o700
const FILE_OF_EVERY_DATABASE = 'PG_VERSION'
const LONGEST_WAIT_FOR_OTHERS_IN_MILLISECONDS = 30_000
const LONGEST_WAIT_FOR_SERVER_IN_MILLISECONDS = 10_000
const LONGEST_WAIT_FOR_ANSWER_IN_MILLISECONDS = 30_000

export type Queries = PgDatabase<PgQueryResultHKT>

type LentConnection<Asked extends Queries = Queries> = {
  queries: Asked
  release: (problem?: unknown) => Promise<void>
}

type Connections = {
  borrow: () => Promise<LentConnection>
  migrate: () => Promise<void>
  close: () => Promise<void>
}

export type OpenedDatabase = LentConnection & { outcome: 'opened'; migrate: Connections['migrate'] }

export type Database = {
  isFolder: boolean
  exists: () => Promise<boolean | Failure>
  open: () => Promise<OpenedDatabase | Failure>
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

const keepOpen = ({ borrow, migrate, close }: Connections): Database => {
  let migration: Promise<void> | null = null
  return {
    isFolder: false,
    exists: async () => true,
    open: async () => {
      try {
        migration ??= migrate()
        await migration
      } catch (error) {
        migration = null
        return describeUnopenedDatabase(nameCause(error))
      }
      try {
        return { outcome: 'opened', migrate, ...(await borrow()) }
      } catch (error) {
        return describeUnopenedDatabase(nameCause(error))
      }
    },
    close,
  }
}

const openPostgres = (address: string, longestWaitForAnswer: number): Database => {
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
  const borrow = async () => {
    const client = await pool.connect()
    return {
      queries: connectToServer(client),
      release: async (problem?: unknown) => client.release(problem !== undefined),
    }
  }
  return keepOpen({
    borrow,
    migrate: () =>
      runMigrations(async (migrations) =>
        useAndRelease(await borrow(), (queries) => migrateServer(queries, migrations)),
      ),
    close: () => pool.end(),
  })
}

const connectInProcess = (folder?: string) => {
  const client = new PGlite(folder)
  const queries = connectToFolder(client)
  return {
    queries,
    migrate: () => runMigrations((migrations) => migrateFolder(queries, migrations)),
    close: () => client.close(),
  }
}

export const openInMemoryDatabase = (): Database => {
  const { queries, migrate, close } = connectInProcess()
  return keepOpen({ borrow: async () => ({ queries, release: async () => {} }), migrate, close })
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
      await migrate()
      return { outcome: 'opened', queries, migrate, release }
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
  return {
    isFolder: true,
    exists: async () => {
      try {
        await access(join(folder, FILE_OF_EVERY_DATABASE))
        return true
      } catch (error) {
        const cause = nameCause(error)
        return cause === 'ENOENT' ? false : describeUnopenedDatabase(cause)
      }
    },
    open: async () => {
      userCount += 1
      shared ??= openFolderAlone(folder, longestWait).catch((error: unknown) =>
        describeUnopenedDatabase(nameCause(error)),
      )
      const opened = await shared
      if (opened.outcome === 'opened') return { ...opened, release }
      await release()
      return opened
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
      return openPostgres(choice.address, longestWaitForAnswer)
    case 'other-folder':
      return openFolder(resolve(fileURLToPath(choice.address)), longestWaitForOthers)
    case 'data-folder':
      return openFolder(DATABASE_FOLDER, longestWaitForOthers)
  }
}
