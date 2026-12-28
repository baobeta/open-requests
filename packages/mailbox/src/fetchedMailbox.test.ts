import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import { writeLastFetch } from '@open-requests/core/fetchedMail'
import { checkMailbox } from './checkMailbox.ts'
import { openMailbox } from './fetchedMailbox.ts'
import { writeMailFile } from '@open-requests/files/mailFiles'
import { openInMemoryDatabase } from '@open-requests/store/openDatabase'
import { createStore } from '@open-requests/store/postgresStore'
import { inventedMailbox } from './mailbox.ts'

const owner = { name: 'Mia Berg', address: 'mia@mail.example', isOwn: true }
const question = { day: '2026-11-02', from: inventedPeople.anna, to: [owner], body: 'When is the visit?' }
const answer = { day: '2026-11-03', from: owner, to: [inventedPeople.anna], body: 'On Monday.' }
const threads = [
  makeCase('open', 'direct', 'Visit', [question]).thread,
  makeCase('answered', 'answered', 'Visit', [question, answer]).thread,
]

const FETCHED_AT = '2026-11-12T09:00:00.000Z'
const lastFetch = {
  fetchedAt: FETCHED_AT,
  ownAddress: owner.address,
  query: 'newer_than:30d',
  threadIds: ['open', 'answered'],
}
const askToFetch = { outcome: 'failed', reason: expect.stringContaining('vp run gmail-fetch') }

const database = openInMemoryDatabase()
afterAll(() => database.close())

let directory = ''
let lastFetchFile = ''
let store = createStore(database, '')

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'open-requests-fetched-'))
  lastFetchFile = join(directory, 'last-fetch.json')
  store = createStore(database, directory)
})

afterEach(() => rm(directory, { recursive: true, force: true }))

test('shows the open questions of the fetched emails, without projects or prepared material', async () => {
  await store.saveThreads(threads, FETCHED_AT)
  await writeMailFile(lastFetchFile, writeLastFetch(lastFetch))
  const before = Date.now()
  const opened = await openMailbox('fetched', store, lastFetchFile)
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  const { mailbox } = opened
  expect(mailbox).toMatchObject({ name: 'Gmail of mia@mail.example', projects: [], files: [], contacts: [], roles: [] })
  expect(mailbox.readNow().getTime()).toBeGreaterThanOrEqual(before)
  const checked = await checkMailbox(mailbox, 'rules', { store, readCurrentTime: () => new Date(), log: () => {} })
  expect(checked).toMatchObject({
    outcome: 'checked',
    list: { isOwnMail: true, items: [{ threadId: 'open', quote: 'When is the visit?', project: 'Unsorted' }] },
  })
})

test('a thread of an earlier fetch stays in the database and is not shown', async () => {
  await store.saveThreads(threads, FETCHED_AT)
  await writeMailFile(lastFetchFile, writeLastFetch({ ...lastFetch, threadIds: ['answered'] }))
  const opened = await openMailbox('fetched', store, lastFetchFile)
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  expect((await opened.mailbox.readThreads()).map(({ id }) => id)).toEqual(['answered'])
  expect(await store.readThreads()).toMatchObject({ threads: [{}, {}] })
})

test('asks to fetch first when there are no fetched emails', async () => {
  expect(await openMailbox('fetched', store, lastFetchFile)).toEqual(askToFetch)
})

test('asks to fetch again when the database does not have the emails of the last fetch', async () => {
  await writeMailFile(lastFetchFile, writeLastFetch(lastFetch))
  expect(await openMailbox('fetched', store, lastFetchFile)).toEqual(askToFetch)
})

test('the invented emails need no file and no database', async () => {
  expect(await openMailbox('invented', store, lastFetchFile)).toEqual({ outcome: 'opened', mailbox: inventedMailbox })
})

test('the mailbox of a person is never opened without a sign-in', async () => {
  expect(await openMailbox('gmail', store, lastFetchFile)).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('needs a sign-in'),
  })
})
