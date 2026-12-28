import { afterEach, describe, expect, test } from 'vite-plus/test'
import { startFakePostgres, type FakePostgres, type FakePostgresBehavior } from './fakePostgres.ts'
import { listKnownMigrations } from './migrate.ts'
import { openDatabase, type Database } from './openDatabase.ts'
import { createStore } from './postgresStore.ts'
import type { Store } from './store.ts'

const MORE_THAN_ALL_CONNECTIONS = 12
const BEGIN = /\bbegin\b/
const QUESTION_FOR_MIGRATIONS = /__drizzle_migrations/

let server: FakePostgres
let database: Database
let store: Store

const LAST_KNOWN_MIGRATION = Math.max(...listKnownMigrations())

const openServer = async (behavior: Partial<FakePostgresBehavior>): Promise<void> => {
  server = await startFakePostgres({ lastMigration: LAST_KNOWN_MIGRATION, ...behavior })
  const { address } = server
  database = openDatabase({ outcome: 'chosen', kind: 'postgres', address }, { longestWaitForAnswer: 100 })
  store = createStore(database, 'some-mailbox')
}

afterEach(async () => {
  await database.close()
  server.close()
})

const saveNothing = () => store.saveThreads([], '2026-11-12T09:00:00.000Z')

test('a connection that is lost while the database is opened is a failure, and the program goes on', async () => {
  await openServer({ losesConnectionAt: (text) => QUESTION_FOR_MIGRATIONS.test(text) })
  expect(await saveNothing()).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('The database could not be opened'),
  })
})

test('a connection that is lost while something is saved is a failure, and the program goes on', async () => {
  await openServer({ losesConnectionAt: (text) => BEGIN.test(text) })
  expect(await saveNothing()).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table thread') })
})

test('the database works again after more lost connections than it may have open at once', async () => {
  let beginCount = 0
  await openServer({
    losesConnectionAt: (text) => BEGIN.test(text) && (beginCount += 1) < MORE_THAN_ALL_CONNECTIONS,
  })
  const outcomes = []
  for (let index = 0; index < MORE_THAN_ALL_CONNECTIONS; index += 1) outcomes.push((await saveNothing()).outcome)
  expect(outcomes).toEqual([...Array.from({ length: MORE_THAN_ALL_CONNECTIONS - 1 }, () => 'failed'), 'saved'])
})

test.each([
  ['a change starts', BEGIN],
  ['a change is half done', /from "thread"/],
])('a database that does not answer any more when %s is a failure, and works again later', async (_name, moment) => {
  let isFrozen = false
  await openServer({ isSilentAt: (text) => isFrozen && moment.test(text) })
  expect((await saveNothing()).outcome).toBe('saved')
  isFrozen = true
  expect(await saveNothing()).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table thread') })
  isFrozen = false
  expect((await saveNothing()).outcome).toBe('saved')
})

describe('a database that is behind this program', () => {
  const BEHIND = { outcome: 'failed', reason: expect.stringContaining('run vp run migrate once') }

  test('is neither read nor changed, and the failure names the command that helps', async () => {
    const asked: string[] = []
    await openServer({
      lastMigration: 0,
      isSilentAt: (text) => {
        asked.push(text)
        return false
      },
    })
    expect(await database.readState()).toEqual({ outcome: 'behind', missingCount: listKnownMigrations().length })
    expect(await saveNothing()).toEqual(BEHIND)
    expect(await store.readMarks()).toEqual(BEHIND)
    expect(asked.filter((text) => !QUESTION_FOR_MIGRATIONS.test(text))).toEqual([])
  })

  test('is used as soon as somebody has migrated it, without a restart', async () => {
    const behavior = { lastMigration: 0 }
    server = await startFakePostgres(behavior)
    database = openDatabase({ outcome: 'chosen', kind: 'postgres', address: server.address })
    store = createStore(database, 'some-mailbox')
    expect(await saveNothing()).toEqual(BEHIND)
    behavior.lastMigration = LAST_KNOWN_MIGRATION
    expect(await saveNothing()).toEqual({ outcome: 'saved' })
  })
})
