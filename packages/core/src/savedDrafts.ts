import { z } from 'zod'
import { draftSchema, type Draft } from './draft.ts'
import { parseJson } from './json.ts'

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

export const describeBrokenDrafts = (reason: string): string =>
  `${reason}. Repair or delete data/drafts/drafts.json, then try again. Without the file you start with no drafts`

export const replaceDraft = (drafts: Draft[], draft: Draft): Draft[] => [
  ...drafts.filter(({ requestId }) => requestId !== draft.requestId),
  draft,
]

export const writeSavedDrafts = (drafts: Draft[]): string => `${JSON.stringify(drafts, null, 2)}\n`
