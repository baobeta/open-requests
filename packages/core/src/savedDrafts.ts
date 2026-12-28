import { z } from 'zod'
import { draftSchema, type Draft } from './draft.ts'
import { parseJson } from './json.ts'
import { readRows } from './storedRows.ts'

export type SavedDrafts = { outcome: 'read'; drafts: Draft[] } | { outcome: 'broken'; reason: string }

export type SavedDraft = { outcome: 'saved' } | { outcome: 'failed'; reason: string }

const savedDraftsSchema = z.array(draftSchema)

export const readSavedDrafts = (savedText: string | null): SavedDrafts => {
  if (savedText === null) return { outcome: 'read', drafts: [] }
  const saved = savedDraftsSchema.safeParse(parseJson(savedText))
  return saved.success
    ? { outcome: 'read', drafts: saved.data }
    : { outcome: 'broken', reason: 'The file with the saved drafts is not a list of drafts' }
}

export const readDraftRows = (contents: unknown[]): SavedDrafts => {
  const read = readRows('draft', draftSchema, contents)
  return read.outcome === 'read' ? { outcome: 'read', drafts: read.rows } : { outcome: 'broken', reason: read.reason }
}

export const describeBrokenDrafts = (reason: string): string =>
  `${reason}. The saved drafts were not changed. Check the database, then try again`
