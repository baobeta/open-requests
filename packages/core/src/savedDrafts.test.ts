import { expect, test } from 'vite-plus/test'
import type { Draft } from './draft.ts'
import { describeBrokenDrafts, readDraftRows, readSavedDrafts } from './savedDrafts.ts'

const makeDraft = (requestId: string, reason = 'It needs a decision'): Draft => ({
  requestId,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason,
})

test('reads the drafts of the file and of the database in the same form', () => {
  const drafts = [makeDraft('a'), makeDraft('b')]
  expect(readSavedDrafts(JSON.stringify(drafts))).toEqual({ outcome: 'read', drafts })
  expect(readDraftRows(drafts)).toEqual({ outcome: 'read', drafts })
})

test('counts the entries of the database that are not drafts, and shows nothing of them', () => {
  expect(readDraftRows([makeDraft('a'), { requestId: 'when is the visit?' }])).toEqual({
    outcome: 'broken',
    reason: 'The table draft has 1 entry that cannot be read',
  })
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

test('says what to do when the drafts cannot be read', () => {
  expect(describeBrokenDrafts('The database could not be opened (ECONNREFUSED)')).toBe(
    'The database could not be opened (ECONNREFUSED). The saved drafts were not changed. Check the database, then try again',
  )
})
