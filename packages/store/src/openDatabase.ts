import { access, mkdir } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { Kysely, PostgresDialect } from 'kysely'
import { PGliteDialect } from 'kysely-pglite-dialect'
import { Pool } from 'pg'
import type { Failure } from '@open-requests/core/commandResult'
import type { DatabaseChoice } from '@open-requests/core/databaseChoice'
import { describeBusyDatabase, describeUnopenedDatabase } from '@open-requests/core/storeFailure'
import { nameCause } from './errorCause.ts'
import { takeLock } from './fileLock.ts'
import { migrate } from './migrate.ts'
import type { Tables } from './tables.ts'

export const DATABASE_FOLDER = fileURLToPath(new URL('../../../data/database', import.meta.url))

const ONLY_OWNER_MAY_OPEN = 0o700
const FILE_OF_EVERY_DATABASE = 'PG_VERSION'
const LONGEST_WAIT_FOR_OTHERS_IN_MILLISECONDS = 30_000
const LONGEST_WAIT_FOR_SERVER_IN_MILLISECONDS = 10_000

export type OpenedDatabase = { outcome: 'opened'; queries: Kysely<Tables>; release: () => Promise<void> }

export type Database = {
  exists: () => Promise<boolean | Failure>
  open: () => Promise<OpenedDatabase | Failure>
  close: () => Promise<void>
}

const keepOpen = (queries: Kysely<Tables>): Database => {
  let migration: Promise<void> | null = null
  return {
    exists: async () => true,
    open: async () => {
      try {
        migration ??= migrate(queries)
        await migration
        return { outcome: 'opened', queries, release: async () => {} }
      } catch (error) {
        migration = null
        return describeUnopenedDatabase(nameCause(error))
      }
    },
    close: () => queries.destroy(),
  }
}

const openPostgres = (address: string): Database => {
  const pool = new Pool({
    connectionString: address,
    connectionTimeoutMillis: LONGEST_WAIT_FOR_SERVER_IN_MILLISECONDS,
    allowExitOnIdle: true,
  })
  const continueWithoutLostConnection = (): void => {}
  pool.on('error', continueWithoutLostConnection)
  return keepOpen(new Kysely<Tables>({ dialect: new PostgresDialect({ pool }) }))
}

const connectInProcess = (folder?: string): Kysely<Tables> =>
  new Kysely<Tables>({ dialect: new PGliteDialect(new PGlite(folder)) })

export const openInMemoryDatabase = (): Database => keepOpen(connectInProcess())

const openFolderAlone = async (folder: string, longestWait: number): Promise<OpenedDatabase | Failure> => {
  const lockPath = `${folder}.lock`
  await mkdir(dirname(folder), { recursive: true, mode: ONLY_OWNER_MAY_OPEN })
  const lock = await takeLock(lockPath, longestWait)
  if (lock === null) return describeBusyDatabase(basename(lockPath))
  try {
    await mkdir(folder, { recursive: true, mode: ONLY_OWNER_MAY_OPEN })
    const queries = connectInProcess(folder)
    const release = async (): Promise<void> => {
      try {
        await queries.destroy()
      } finally {
        await lock.release()
      }
    }
    try {
      await migrate(queries)
      return { outcome: 'opened', queries, release }
    } catch (error) {
      await queries.destroy()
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
  longestWaitForOthers = LONGEST_WAIT_FOR_OTHERS_IN_MILLISECONDS,
): Database => {
  switch (choice.kind) {
    case 'postgres':
      return openPostgres(choice.address)
    case 'other-folder':
      return openFolder(resolve(fileURLToPath(choice.address)), longestWaitForOthers)
    case 'data-folder':
      return openFolder(DATABASE_FOLDER, longestWaitForOthers)
  }
}
