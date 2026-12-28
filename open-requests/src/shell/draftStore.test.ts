import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import type { Draft } from '@open-requests/core/draft'
import { createDraftStore } from './draftStore.ts'

const makeDraft = (requestId: string, reason = 'It needs a decision'): Draft => ({
  requestId,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason,
})

let directory = ''
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'drafts-'))
})
afterEach(() => rm(directory, { recursive: true }))

const draftsFile = () => join(directory, 'drafts', 'drafts.json')
const createStore = () => createDraftStore(draftsFile())
const requestIdsOf = async (): Promise<string[]> => {
  const saved = await createStore().readDrafts()
  return saved.outcome === 'read' ? saved.drafts.map(({ requestId }) => requestId).toSorted() : []
}

const runNode = promisify(execFile)
const SAVE_IN_OTHER_PROCESS = `
  const [storeModule, file, name, count] = process.argv.slice(1)
  const { createDraftStore } = await import(storeModule)
  const store = createDraftStore(file)
  for (let index = 0; index < Number(count); index += 1) {
    const requestId = name + ' ' + index
    const saved = await store.saveDraft({ requestId, nextStep: 'person', messages: [], sources: [], reason: 'It needs a decision' })
    if (saved.outcome !== 'saved') throw new Error(saved.reason)
  }
`
const saveInOtherProcess = (name: string, count: number) =>
  runNode(process.execPath, [
    '--input-type=module',
    '--eval',
    SAVE_IN_OTHER_PROCESS,
    new URL('./draftStore.ts', import.meta.url).href,
    draftsFile(),
    name,
    String(count),
  ])

const leaveLockBehind = async (ageInSeconds: number): Promise<string> => {
  const lock = `${draftsFile()}.lock`
  const changedAt = new Date(Date.now() - ageInSeconds * 1000)
  await mkdir(join(directory, 'drafts'))
  await writeFile(lock, '')
  await utimes(lock, changedAt, changedAt)
  return lock
}

test('has no drafts before the first one is saved', async () => {
  expect(await createStore().readDrafts()).toEqual({ outcome: 'read', drafts: [] })
})

test('keeps one draft for each request, also after a restart', async () => {
  const store = createStore()
  expect(await store.saveDraft(makeDraft('a'))).toEqual({ outcome: 'saved' })
  await store.saveDraft(makeDraft('b'))
  await store.saveDraft(makeDraft('a', 'Nobody is known who can help'))
  expect(await createStore().readDrafts()).toEqual({
    outcome: 'read',
    drafts: [makeDraft('b'), makeDraft('a', 'Nobody is known who can help')],
  })
})

test('loses no draft when many are saved at once', async () => {
  const store = createStore()
  const requestIds = Array.from({ length: 20 }, (_, index) => `request ${index}`)
  await Promise.all(requestIds.map((requestId) => store.saveDraft(makeDraft(requestId))))
  expect(await store.readDrafts()).toEqual({ outcome: 'read', drafts: requestIds.map((id) => makeDraft(id)) })
})

test('loses no draft when several programs save at once', async () => {
  const names = ['first', 'second', 'third', 'fourth']
  await Promise.all(names.map((name) => saveInOtherProcess(name, 10)))
  const expected = names.flatMap((name) => Array.from({ length: 10 }, (_, index) => `${name} ${index}`))
  expect(await requestIdsOf()).toEqual(expected.toSorted())
  expect(await readdir(join(directory, 'drafts'))).toEqual(['drafts.json'])
}, 20_000)

test('saves after a program stopped in the middle, also when many try at once', async () => {
  await leaveLockBehind(11)
  const requestIds = Array.from({ length: 20 }, (_, index) => `request ${index}`)
  const saved = await Promise.all(requestIds.map((requestId) => createStore().saveDraft(makeDraft(requestId))))
  expect(saved).toEqual(requestIds.map(() => ({ outcome: 'saved' })))
  expect(await requestIdsOf()).toEqual(requestIds.toSorted())
  expect(await readdir(join(directory, 'drafts'))).toEqual(['drafts.json'])
}, 20_000)

test('says so when another program keeps saving, and leaves its lock alone', async () => {
  const lock = await leaveLockBehind(0)
  expect(await createStore().saveDraft(makeDraft('a'))).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('Another program is saving a draft'),
  })
  expect(await readdir(join(directory, 'drafts'))).toEqual([lock.slice(lock.lastIndexOf('/') + 1)])
}, 20_000)

test('leaves no temporary file behind', async () => {
  await createStore().saveDraft(makeDraft('a'))
  expect(await readdir(join(directory, 'drafts'))).toEqual(['drafts.json'])
})

test('reports a broken file and never overwrites it', async () => {
  const file = join(directory, 'broken.json')
  await writeFile(file, '[{"requestId":')
  const store = createDraftStore(file)
  expect(await store.readDrafts()).toMatchObject({ outcome: 'broken' })
  expect(await store.saveDraft(makeDraft('a'))).toEqual({ outcome: 'failed', reason: expect.stringContaining(file) })
  expect(await readFile(file, 'utf8')).toBe('[{"requestId":')
})

test('reports a file that cannot be read or written', async () => {
  const store = createDraftStore(directory)
  expect(await store.readDrafts()).toMatchObject({ outcome: 'broken', reason: expect.stringContaining('EISDIR') })
  await writeFile(join(directory, 'file'), '')
  const blockedStore = createDraftStore(join(directory, 'file', 'drafts.json'))
  expect(await blockedStore.saveDraft(makeDraft('a'))).toMatchObject({ outcome: 'failed' })
})
