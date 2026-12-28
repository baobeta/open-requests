import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { expect, test } from 'vite-plus/test'
import { chooseDatabase } from '@open-requests/core/databaseChoice'
import { testJobs } from './jobTests.ts'
import { openDatabase, useAndRelease, type Database } from './openDatabase.ts'
import { testPeople } from './peopleTests.ts'
import { createStore } from './postgresStore.ts'
import { testStore } from './storeTests.ts'

const PROGRAMS_AT_ONCE = 8

const readServerAddress = (): string => {
  const choice = chooseDatabase(process.env)
  if (choice.outcome === 'failed' || choice.kind !== 'postgres')
    throw new Error('Run these tests with vp run store-check')
  return choice.address
}

const openOnServer = (address = readServerAddress()): Database =>
  openDatabase({ outcome: 'chosen', kind: 'postgres', address })

testStore('a Postgres server', () => ({ database: openOnServer(), databaseOfOther: openOnServer() }))
testPeople('people on a Postgres server', () => ({ database: openOnServer(), databaseOfOther: openOnServer() }))
testJobs('jobs on a Postgres server', () => ({ database: openOnServer(), databaseOfOther: openOnServer() }))

test('many programs that start at once on an empty database all come up', async () => {
  const name = `empty-${randomUUID()}`
  const server = openOnServer()
  const opened = await server.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  await useAndRelease(opened, (queries) => queries.execute(sql`create database ${sql.identifier(name)}`))
  await server.close()
  const address = new URL(readServerAddress())
  address.pathname = name
  const programs = Array.from({ length: PROGRAMS_AT_ONCE }, () => openOnServer(address.href))
  const openings = await Promise.all(programs.map((program) => program.open()))
  for (const opening of openings) if (opening.outcome === 'opened') await opening.release()
  await Promise.all(programs.map((program) => program.close()))
  expect(openings.map(({ outcome }) => outcome)).toEqual(programs.map(() => 'opened'))
})

test('a connection that the server ends in the middle of a change does not stop the program', async () => {
  const database = openOnServer()
  const [changing, other] = [await database.open(), await database.open()]
  if (changing.outcome === 'failed' || other.outcome === 'failed') throw new Error('The database did not open')
  const change = useAndRelease(changing, (queries) =>
    queries.transaction(async (transaction) => {
      const own = await transaction.execute(sql`select pg_backend_pid() as id`)
      const [{ id }] = (own as unknown as { rows: [{ id: number }] }).rows
      await other.queries.execute(sql`select pg_terminate_backend(${id})`)
      await transaction.execute(sql`select 1`)
    }),
  )
  await expect(change).rejects.toThrow()
  await other.release()
  expect(await createStore(database, randomUUID()).readMarks()).toEqual({ outcome: 'read', marks: {} })
  await database.close()
})

test('a question that the server does not answer in time ends, and the next one is answered', async () => {
  const choice = { outcome: 'chosen', kind: 'postgres', address: readServerAddress() } as const
  const database = openDatabase(choice, { longestWaitForAnswer: 200 })
  const opened = await database.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  await expect(useAndRelease(opened, (queries) => queries.execute(sql`select pg_sleep(5)`))).rejects.toThrow()
  expect(await createStore(database, randomUUID()).readMarks()).toEqual({ outcome: 'read', marks: {} })
  await database.close()
})
