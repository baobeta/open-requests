import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Draft } from '../core/draft.ts'
import {
  readSavedDrafts,
  replaceDraft,
  writeSavedDrafts,
  type SavedDraft,
  type SavedDrafts,
} from '../core/savedDrafts.ts'

export const DRAFTS_FILE = fileURLToPath(new URL('../../drafts/drafts.json', import.meta.url))

export type DraftStore = {
  readDrafts: () => Promise<SavedDrafts>
  saveDraft: (draft: Draft) => Promise<SavedDraft>
}

const errorCodeOf = (error: unknown): string =>
  error instanceof Error ? ((error as NodeJS.ErrnoException).code ?? error.message) : String(error)

const readDraftsFile = async (path: string): Promise<SavedDrafts> => {
  try {
    return readSavedDrafts(await readFile(path, 'utf8'))
  } catch (error) {
    const errorCode = errorCodeOf(error)
    return errorCode === 'ENOENT'
      ? readSavedDrafts(null)
      : { outcome: 'broken', reason: `The file with the saved drafts cannot be read (${errorCode})` }
  }
}

const replaceFile = async (path: string, text: string): Promise<SavedDraft> => {
  const temporaryPath = `${path}.${randomUUID()}.tmp`
  try {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(temporaryPath, text)
    await rename(temporaryPath, path)
    return { outcome: 'saved' }
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => {})
    return { outcome: 'failed', reason: `The file with the saved drafts cannot be written (${errorCodeOf(error)})` }
  }
}

const addDraftToFile = async (path: string, draft: Draft): Promise<SavedDraft> => {
  const saved = await readDraftsFile(path)
  return saved.outcome === 'read'
    ? replaceFile(path, writeSavedDrafts(replaceDraft(saved.drafts, draft)))
    : { outcome: 'failed', reason: `${saved.reason}. A person must repair or remove ${path} first` }
}

export const createDraftStore = (path: string): DraftStore => {
  let lastSave: Promise<unknown> = Promise.resolve()
  return {
    readDrafts: () => readDraftsFile(path),
    saveDraft: (draft) => {
      const save = lastSave.then(() => addDraftToFile(path, draft))
      lastSave = save
      return save
    },
  }
}
