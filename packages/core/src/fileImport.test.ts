import { expect, test } from 'vite-plus/test'
import type { Draft } from './draft.ts'
import { describeImport, readDraftsToImport } from './fileImport.ts'

const draft: Draft = { requestId: 'a', nextStep: 'person', messages: [], sources: [], reason: 'It needs a decision' }

test('reads the drafts of the old file', () => {
  expect(readDraftsToImport(JSON.stringify([draft]))).toEqual({ outcome: 'read', drafts: [draft] })
})

test('a file that is not there is not an error', () => {
  expect(readDraftsToImport(null)).toEqual({ outcome: 'read', drafts: null })
})

test('says that the file is broken, and imports nothing', () => {
  expect(readDraftsToImport('{')).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('data/drafts/drafts.json cannot be read'),
  })
})

test('reports counts only', () => {
  expect(describeImport({ outcome: 'imported', newCount: 18, knownCount: 0 })).toBe(
    'Drafts: 18 imported, 0 already in the database.',
  )
  expect(describeImport({ outcome: 'no-file' })).toBe(
    'Drafts: nothing to import, because data/drafts/drafts.json does not exist.',
  )
})
