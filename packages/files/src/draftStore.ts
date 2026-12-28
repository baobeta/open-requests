import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { Draft } from '@open-requests/core/draft'
import {
  readSavedDrafts,
  replaceDraft,
  writeSavedDrafts,
  type SavedDraft,
  type SavedDrafts,
} from '@open-requests/core/savedDrafts'
import { takeLock } from './fileLock.ts'

export const DRAFTS_FILE = fileURLToPath(new URL('../../../data/drafts/drafts.json', import.meta.url))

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

const cannotBeWritten = (error: unknown): SavedDraft => ({
  outcome: 'failed',
  reason: `The file with the saved drafts cannot be written (${errorCodeOf(error)})`,
})

const replaceFile = async (path: string, text: string): Promise<SavedDraft> => {
  const temporaryPath = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temporaryPath, text)
    await rename(temporaryPath, path)
    return { outcome: 'saved' }
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => {})
    return cannotBeWritten(error)
  }
}

const addDraftToFile = async (path: string, draft: Draft): Promise<SavedDraft> => {
  const saved = await readDraftsFile(path)
  return saved.outcome === 'read'
    ? replaceFile(path, writeSavedDrafts(replaceDraft(saved.drafts, draft)))
    : { outcome: 'failed', reason: `${saved.reason}. A person must repair or remove ${path} first` }
}

const addDraftWhileLocked = async (path: string, draft: Draft): Promise<SavedDraft> => {
  const lockPath = `${path}.lock`
  try {
    const lock = await takeLock(lockPath)
    if (lock === null)
      return {
        outcome: 'failed',
        reason: `Another program is saving a draft at this moment. Save it again in a few seconds. If this does not help, a person must remove ${lockPath}`,
      }
    try {
      return await addDraftToFile(path, draft)
    } finally {
      await lock.release()
    }
  } catch (error) {
    return cannotBeWritten(error)
  }
}

export const createDraftStore = (path: string): DraftStore => {
  let lastSave: Promise<unknown> = Promise.resolve()
  return {
    readDrafts: () => readDraftsFile(path),
    saveDraft: (draft) => {
      const save = lastSave.then(() => addDraftWhileLocked(path, draft))
      lastSave = save
      return save
    },
  }
}
