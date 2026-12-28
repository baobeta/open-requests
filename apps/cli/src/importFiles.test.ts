import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import type { Draft } from '@open-requests/core/draft'
import { openMailbox } from '@open-requests/mailbox/fetchedMailbox'
import { openInMemoryDatabase } from '@open-requests/store/openDatabase'
import { createStore } from '@open-requests/store/postgresStore'
import { importFiles } from './importFiles.ts'

const { mia, anna } = inventedPeople
const question = { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' }
const threads = ['first', 'second'].map((id) => makeCase(id, 'direct', 'Visit', [question]).thread)
const makeDraft = (requestId: string, reason: string): Draft => ({
  requestId,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason,
})
const mail = { fetchedAt: '2026-11-12T09:00:00.000Z', ownAddress: 'mia@mail.example', query: 'is:unread', threads }

const database = openInMemoryDatabase()
afterAll(() => database.close())

let directory = ''
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'open-requests-import-'))
})
afterEach(() => rm(directory, { recursive: true, force: true }))

const prepareImport = () => {
  const inFolder = (name: string) => join(directory, name)
  const parts = {
    draftsFile: inFolder('drafts.json'),
    threadsFile: inFolder('threads.json'),
    lastFetchFile: inFolder('last-fetch.json'),
    inventedStore: createStore(database, `${directory} invented`),
    fetchedStore: createStore(database, `${directory} fetched`),
    readNow: () => new Date('2026-12-28T10:00:00Z'),
  }
  return { ...parts, run: () => importFiles(parts) }
}

test('brings drafts and emails over once, keeps the files, and prints only counts', async () => {
  const { run, draftsFile, threadsFile, lastFetchFile, inventedStore, fetchedStore } = prepareImport()
  const files = [JSON.stringify([makeDraft('a', 'Secret'), makeDraft('b', 'Secret')]), JSON.stringify(mail)]
  await writeFile(draftsFile, files[0] ?? '')
  await writeFile(threadsFile, files[1] ?? '')

  expect(await run()).toEqual({
    outcome: 'done',
    text: 'Drafts: 2 imported, 0 already in the database.\nThreads: 2 imported, 0 already in the database.',
  })
  expect(await inventedStore.readDrafts()).toMatchObject({ drafts: [{ requestId: 'a' }, { requestId: 'b' }] })
  const opened = await openMailbox('fetched', fetchedStore, lastFetchFile)
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  expect(opened.mailbox.name).toBe('Gmail of mia@mail.example')
  expect(await opened.mailbox.readThreads()).toEqual(threads)

  const before = await Promise.all([inventedStore.readDrafts(), fetchedStore.readThreads(), readFile(lastFetchFile)])
  expect(await run()).toEqual({
    outcome: 'done',
    text: 'Drafts: 0 imported, 2 already in the database.\nThreads: 0 imported, 2 already in the database.',
  })
  expect(await Promise.all([inventedStore.readDrafts(), fetchedStore.readThreads(), readFile(lastFetchFile)])).toEqual(
    before,
  )
  expect([await readFile(draftsFile, 'utf8'), await readFile(threadsFile, 'utf8')]).toEqual(files)
})

test('never replaces a newer draft', async () => {
  const { run, draftsFile, inventedStore } = prepareImport()
  await inventedStore.saveDraft(makeDraft('a', 'Newer'), '2026-12-27T10:00:00.000Z')
  await writeFile(draftsFile, JSON.stringify([makeDraft('a', 'Older')]))
  expect(await run()).toMatchObject({ text: expect.stringContaining('Drafts: 0 imported, 1 already') })
  expect(await inventedStore.readDrafts()).toMatchObject({ drafts: [{ reason: 'Newer' }] })
})

test('never replaces a newer thread, also when the note about the last fetch is missing', async () => {
  const { run, threadsFile, fetchedStore } = prepareImport()
  const newer = makeCase('first', 'direct', 'Visit', [question, { ...question, day: '2026-11-13' }]).thread
  await fetchedStore.saveThreads([newer], '2026-11-14T09:00:00.000Z')
  await writeFile(threadsFile, JSON.stringify(mail))
  expect(await run()).toMatchObject({ text: expect.stringContaining('Threads: 1 imported, 1 already') })
  expect(await fetchedStore.readThreads()).toMatchObject({ threads: [{ thread: newer }, { thread: threads[1] }] })
})

test('missing files are no error, and nothing is written', async () => {
  const { run } = prepareImport()
  expect(await run()).toMatchObject({ outcome: 'done', text: expect.stringContaining('does not exist') })
  expect(await readdir(directory)).toEqual([])
})

test('a broken file stops the import before anything is saved', async () => {
  const { run, draftsFile, threadsFile, inventedStore } = prepareImport()
  await writeFile(draftsFile, JSON.stringify([makeDraft('a', 'Secret')]))
  await writeFile(threadsFile, '{ broken')
  expect(await run()).toMatchObject({ outcome: 'failed', reason: expect.stringContaining('threads.json') })
  expect(await inventedStore.readDrafts()).toEqual({ outcome: 'read', drafts: [] })
})

test('a file that is there but cannot be read is not reported as missing', async () => {
  const { run } = { run: () => importFiles({ ...prepareImport(), draftsFile: directory }) }
  await expect(run()).rejects.toMatchObject({ code: 'EISDIR' })
})
