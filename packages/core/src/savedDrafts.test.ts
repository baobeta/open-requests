import { expect, test } from 'vite-plus/test'
import type { Draft } from './draft.ts'
import { describeBrokenDrafts, readSavedDrafts, replaceDraft, writeSavedDrafts } from './savedDrafts.ts'

const makeDraft = (requestId: string, reason = 'It needs a decision'): Draft => ({
  requestId,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason,
})

test('reads the drafts that were written', () => {
  const drafts = [makeDraft('a'), makeDraft('b')]
  expect(readSavedDrafts(writeSavedDrafts(drafts))).toEqual({ outcome: 'read', drafts })
})

test('reads drafts that were saved before a message could have a copy', () => {
  const oldDraft = { ...makeDraft('a'), nextStep: 'reply', messages: [{ to: 'anna@client-a.example', text: 'Hello' }] }
  expect(readSavedDrafts(JSON.stringify([oldDraft]))).toMatchObject({
    outcome: 'read',
    drafts: [{ messages: [{ to: 'anna@client-a.example', copyTo: null, text: 'Hello' }] }],
  })
})

test('no file yet means no drafts', () => {
  expect(readSavedDrafts(null)).toEqual({ outcome: 'read', drafts: [] })
})

test.each(['', '{', '{}', '[{"requestId":"a"}]', 'null'])('reports a broken file: %s', (text) => {
  expect(readSavedDrafts(text)).toEqual({ outcome: 'broken', reason: expect.stringContaining('not a list of drafts') })
})

test('says which file to repair or delete', () => {
  const saved = readSavedDrafts('{')
  expect(saved.outcome === 'broken' && describeBrokenDrafts(saved.reason)).toBe(
    'The file with the saved drafts is not a list of drafts. Repair or delete data/drafts/drafts.json, then try again. Without the file you start with no drafts',
  )
})

test('a new draft replaces the old one for the same request and keeps the others', () => {
  const drafts = [makeDraft('a'), makeDraft('b')]
  const newDraft = makeDraft('a', 'Nobody is known who can help')
  expect(replaceDraft(drafts, newDraft)).toEqual([makeDraft('b'), newDraft])
  expect(drafts).toEqual([makeDraft('a'), makeDraft('b')])
})
