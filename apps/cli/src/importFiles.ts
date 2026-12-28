import { readFile } from 'node:fs/promises'
import type { CommandResult, Failure } from '@open-requests/core/commandResult'
import type { Draft } from '@open-requests/core/draft'
import { writeLastFetch, type FetchedMail } from '@open-requests/core/fetchedMail'
import {
  chooseMailToImport,
  describeImport,
  readFilesToImport,
  type ImportedPart,
} from '@open-requests/core/fileImport'
import { findChangedThreads } from '@open-requests/core/threadChecks'
import { readMailFile, writeMailFile } from '@open-requests/files/mailFiles'
import { hashThread } from '@open-requests/store/hashes'
import type { Store } from '@open-requests/store/store'

export type ImportParts = {
  draftsFile: string
  threadsFile: string
  lastFetchFile: string
  inventedStore: Store
  fetchedStore: Store
  readNow: () => Date
}

const readFileIfThere = async (path: string): Promise<string | null> => {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

const importDrafts = async (
  drafts: Draft[] | null,
  { inventedStore, readNow }: ImportParts,
): Promise<ImportedPart | Failure> => {
  if (drafts === null) return { outcome: 'no-file' }
  const saved = await inventedStore.addMissingDrafts(drafts, readNow().toISOString())
  if (saved.outcome === 'failed') return saved
  return { outcome: 'imported', newCount: saved.addedCount, knownCount: drafts.length - saved.addedCount }
}

const importMail = async (
  mail: FetchedMail | null,
  { fetchedStore, lastFetchFile }: ImportParts,
): Promise<ImportedPart | Failure> => {
  if (mail === null) return { outcome: 'no-file' }
  const stored = await fetchedStore.readThreads()
  if (stored.outcome === 'failed') return stored
  const choice = chooseMailToImport(mail, await readMailFile(lastFetchFile), stored.threads)
  if (choice.outcome === 'newer-is-there') return choice
  const { threads, lastFetch } = choice
  const hashedThreads = threads.map((thread) => ({ thread, contentHash: hashThread(thread) }))
  const newCount = findChangedThreads(hashedThreads, stored.threads).length
  const saved = await fetchedStore.saveThreads(threads, lastFetch.fetchedAt)
  if (saved.outcome === 'failed') return saved
  const written = await writeMailFile(lastFetchFile, writeLastFetch(lastFetch))
  if (written.outcome === 'failed') return written
  return { outcome: 'imported', newCount, knownCount: mail.threads.length - newCount }
}

export const importFiles = async (parts: ImportParts): Promise<CommandResult> => {
  const files = readFilesToImport(await readFileIfThere(parts.draftsFile), await readFileIfThere(parts.threadsFile))
  if (files.outcome === 'failed') return files
  const drafts = await importDrafts(files.drafts, parts)
  if (drafts.outcome === 'failed') return drafts
  const threads = await importMail(files.mail, parts)
  if (threads.outcome === 'failed') return threads
  return { outcome: 'done', text: describeImport({ drafts, threads }) }
}
