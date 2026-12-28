import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { CommandResult } from '@open-requests/core/commandResult'
import { describeImport, readDraftsToImport } from '@open-requests/core/fileImport'
import type { Store } from '@open-requests/store/store'

export type ImportParts = { draftsFile: string; store: Store; readNow: () => Date }

export const DRAFTS_FILE = fileURLToPath(new URL('../../../data/drafts/drafts.json', import.meta.url))

const readFileIfThere = async (path: string): Promise<string | null> => {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export const importFiles = async ({ draftsFile, store, readNow }: ImportParts): Promise<CommandResult> => {
  const read = readDraftsToImport(await readFileIfThere(draftsFile))
  if (read.outcome === 'failed') return read
  const { drafts } = read
  if (drafts === null) return { outcome: 'done', text: describeImport({ outcome: 'no-file' }) }
  const saved = await store.addMissingDrafts(drafts, readNow().toISOString())
  if (saved.outcome === 'failed') return saved
  const { addedCount } = saved
  return {
    outcome: 'done',
    text: describeImport({ outcome: 'imported', newCount: addedCount, knownCount: drafts.length - addedCount }),
  }
}
