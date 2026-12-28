import type { Failure } from './commandResult.ts'
import type { Draft } from './draft.ts'
import { readSavedDrafts } from './savedDrafts.ts'

const DRAFTS_FILE_NAME = 'data/drafts/drafts.json'

export type DraftsToImport = { outcome: 'read'; drafts: Draft[] | null }

export type ImportedDrafts = { outcome: 'no-file' } | { outcome: 'imported'; newCount: number; knownCount: number }

const BROKEN_FILE: Failure = {
  outcome: 'failed',
  reason: `${DRAFTS_FILE_NAME} cannot be read, so nothing was imported. The file was not changed`,
}

export const readDraftsToImport = (text: string | null): DraftsToImport | Failure => {
  if (text === null) return { outcome: 'read', drafts: null }
  const saved = readSavedDrafts(text)
  return saved.outcome === 'broken' ? BROKEN_FILE : { outcome: 'read', drafts: saved.drafts }
}

export const describeImport = (imported: ImportedDrafts): string =>
  imported.outcome === 'no-file'
    ? `Drafts: nothing to import, because ${DRAFTS_FILE_NAME} does not exist.`
    : `Drafts: ${imported.newCount} imported, ${imported.knownCount} already in the database.`
