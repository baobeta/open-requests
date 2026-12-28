import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { expect, test } from 'vite-plus/test'
import { chooseDatabase } from '@open-requests/core/databaseChoice'
import { openDatabase, type Database } from './openDatabase.ts'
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

test('many programs that start at once on an empty database all come up', async () => {
  const name = `empty-${randomUUID()}`
  const server = openOnServer()
  const opened = await server.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  await opened.queries.execute(sql`create database ${sql.identifier(name)}`)
  await server.close()
  const address = new URL(readServerAddress())
  address.pathname = name
  const programs = Array.from({ length: PROGRAMS_AT_ONCE }, () => openOnServer(address.href))
  const outcomes = await Promise.all(programs.map((program) => program.open()))
  await Promise.all(programs.map((program) => program.close()))
  expect(outcomes).toEqual(programs.map(() => expect.objectContaining({ outcome: 'opened' })))
})
