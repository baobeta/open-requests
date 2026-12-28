import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vite-plus/test'
import type { Draft } from '@open-requests/core/draft'
import { openDatabase, openInMemoryDatabase } from './openDatabase.ts'
import { createStore } from './postgresStore.ts'
import { testStore } from './storeTests.ts'

testStore('an in-process database', () => {
  const database = openInMemoryDatabase()
  return { database, databaseOfOther: database }
})

test('reading from a folder without a database finds nothing, and creates nothing', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'open-requests-no-store-'))
  const address = pathToFileURL(join(directory, 'database')).href
  const store = createStore(openDatabase({ outcome: 'chosen', kind: 'other-folder', address }), 'some-mailbox')
  expect(await store.readMarks()).toEqual({ outcome: 'read', marks: {} })
  expect(await store.readDrafts()).toEqual({ outcome: 'read', drafts: [] })
  expect(await store.readThreads()).toEqual({ outcome: 'read', threads: [] })
  expect(await store.readChecks('claude-invented@1')).toEqual({ outcome: 'read', checks: [] })
  expect(await readdir(directory)).toEqual([])
  await rm(directory, { recursive: true })
})

test('a database that cannot be opened is a failure and not an error', async () => {
  const address = 'postgres://mia:some-password@127.0.0.1:9/requests'
  const store = createStore(openDatabase({ outcome: 'chosen', kind: 'postgres', address }), 'some-mailbox')
  const reason = 'The database could not be opened (ECONNREFUSED)'
  const draft: Draft = { requestId: 'a', nextStep: 'person', messages: [], sources: [], reason: 'It needs a decision' }
  expect(await store.readMarks()).toEqual({ outcome: 'failed', reason })
  expect(await store.readDrafts()).toEqual({ outcome: 'broken', reason })
  expect(await store.saveDraft(draft, '2026-11-12T09:00:00Z')).toEqual({ outcome: 'failed', reason })
  await store.close()
})
