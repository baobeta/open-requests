import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import type { Draft } from '../core/draft.ts'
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

const createStore = () => createDraftStore(join(directory, 'drafts', 'drafts.json'))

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
