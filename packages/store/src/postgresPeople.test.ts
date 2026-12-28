import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vite-plus/test'
import { openDatabase, openInMemoryDatabase } from './openDatabase.ts'
import { testPeople } from './peopleTests.ts'
import { createPeople } from './postgresPeople.ts'

testPeople('people in an in-process database', () => {
  const database = openInMemoryDatabase()
  return { database, databaseOfOther: database }
})

test('asking for a session without a database finds nobody, and creates nothing', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'open-requests-no-people-'))
  const address = pathToFileURL(join(directory, 'database')).href
  const people = createPeople(openDatabase({ outcome: 'chosen', kind: 'other-folder', address }))
  expect(await people.readSession('some-hash')).toEqual({ outcome: 'missing' })
  expect(await people.readConnection('some-person')).toEqual({ outcome: 'missing' })
  expect(await readdir(directory)).toEqual([])
  await rm(directory, { recursive: true })
})

test('a database that cannot be opened is a failure and not an error', async () => {
  const address = 'postgres://mia:some-password@127.0.0.1:9/requests'
  const database = openDatabase({ outcome: 'chosen', kind: 'postgres', address })
  const people = createPeople(database)
  const failed = { outcome: 'failed', reason: 'The database could not be opened (ECONNREFUSED)' }
  expect(await people.readSession('some-hash')).toEqual(failed)
  expect(await people.takeAttempt('some-hash')).toEqual(failed)
  expect(await people.deletePerson('some-person')).toEqual(failed)
  await database.close()
})
