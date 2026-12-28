import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeEach, expect, test } from 'vite-plus/test'
import type { Draft } from '@open-requests/core/draft'
import { openInMemoryDatabase } from '@open-requests/store/openDatabase'
import { createStore } from '@open-requests/store/postgresStore'
import { DRAFTS_FILE, importFiles } from './importFiles.ts'

const LONGEST_TEST_IN_MILLISECONDS = 30_000

const WORKSPACE_ROOT = fileURLToPath(new URL('../../../', import.meta.url))

const makeDraft = (requestId: string, reason: string): Draft => ({
  requestId,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason,
})

const database = openInMemoryDatabase()
afterAll(() => database.close())

let directory = ''
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'open-requests-import-'))
})
afterEach(() => rm(directory, { recursive: true, force: true }))

const prepareImport = () => {
  const parts = {
    draftsFile: join(directory, 'drafts.json'),
    store: createStore(database, directory),
    readNow: () => new Date('2026-12-28T10:00:00Z'),
  }
  return { ...parts, run: () => importFiles(parts) }
}

test('looks for the drafts of older versions in the data folder of the workspace', () => {
  expect(relative(WORKSPACE_ROOT, DRAFTS_FILE)).toBe('data/drafts/drafts.json')
})

test(
  'brings drafts over once, keeps the file, and prints only counts',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async () => {
    const { run, draftsFile, store } = prepareImport()
    const file = JSON.stringify([makeDraft('a', 'Secret'), makeDraft('b', 'Secret')])
    await writeFile(draftsFile, file)
    expect(await run()).toEqual({ outcome: 'done', text: 'Drafts: 2 imported, 0 already in the database.' })
    const before = await store.readDrafts()
    expect(before).toMatchObject({ drafts: [{ requestId: 'a' }, { requestId: 'b' }] })
    expect(await run()).toEqual({ outcome: 'done', text: 'Drafts: 0 imported, 2 already in the database.' })
    expect(await store.readDrafts()).toEqual(before)
    expect(await readFile(draftsFile, 'utf8')).toBe(file)
  },
)

test('never replaces a newer draft', async () => {
  const { run, draftsFile, store } = prepareImport()
  await store.saveDraft(makeDraft('a', 'Newer'), '2026-12-27T10:00:00.000Z')
  await writeFile(draftsFile, JSON.stringify([makeDraft('a', 'Older')]))
  expect(await run()).toMatchObject({ text: expect.stringContaining('Drafts: 0 imported, 1 already') })
  expect(await store.readDrafts()).toMatchObject({ drafts: [{ reason: 'Newer' }] })
})

test('a missing file is no error, and nothing is written', async () => {
  const { run } = prepareImport()
  expect(await run()).toMatchObject({ outcome: 'done', text: expect.stringContaining('does not exist') })
  expect(await readdir(directory)).toEqual([])
})

test('a broken file stops the import before anything is saved', async () => {
  const { run, draftsFile, store } = prepareImport()
  await writeFile(draftsFile, '{ broken')
  expect(await run()).toMatchObject({ outcome: 'failed', reason: expect.stringContaining('drafts.json') })
  expect(await store.readDrafts()).toEqual({ outcome: 'read', drafts: [] })
})

test('a file that is there but cannot be read is not reported as missing', async () => {
  const { store, readNow } = prepareImport()
  await expect(importFiles({ draftsFile: directory, store, readNow })).rejects.toMatchObject({ code: 'EISDIR' })
})
