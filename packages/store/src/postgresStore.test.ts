import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vite-plus/test'
import { openDatabase, openInMemoryDatabase } from './openDatabase.ts'
import { createStore } from './postgresStore.ts'
import { testStore } from './storeTests.ts'

testStore('an in-process database', openInMemoryDatabase)

test('reading from a folder without a database finds nothing, and creates nothing', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'open-requests-no-store-'))
  const address = pathToFileURL(join(directory, 'database')).href
  const store = createStore(openDatabase({ outcome: 'chosen', kind: 'other-folder', address }), 'some-mailbox')
  expect(await store.readMarks()).toEqual({ outcome: 'read', marks: {} })
  expect(await readdir(directory)).toEqual([])
  await rm(directory, { recursive: true })
})

test('a database that cannot be opened is a failure and not an error', async () => {
  const address = 'postgres://mia:some-password@127.0.0.1:9/requests'
  const store = createStore(openDatabase({ outcome: 'chosen', kind: 'postgres', address }), 'some-mailbox')
  expect(await store.readMarks()).toEqual({
    outcome: 'failed',
    reason: 'The database could not be opened (ECONNREFUSED)',
  })
  await store.close()
})
