import type { Failure } from './commandResult.ts'
import type { Draft } from './draft.ts'
import { readFetchedMail, readLastFetch, type FetchedMail, type LastFetch } from './fetchedMail.ts'
import type { Thread } from './mail.ts'
import { readSavedDrafts } from './savedDrafts.ts'
import type { StoredThread } from './threadChecks.ts'

const DRAFTS_FILE_NAME = 'data/drafts/drafts.json'
const THREADS_FILE_NAME = 'data/mail/threads.json'

export type FilesToImport = { outcome: 'read'; drafts: Draft[] | null; mail: FetchedMail | null }

export type MailToImport =
  | { outcome: 'chosen'; lastFetch: LastFetch; threads: Thread[] }
  | { outcome: 'newer-is-there' }

export type ImportedPart =
  | { outcome: 'no-file' }
  | { outcome: 'newer-is-there' }
  | { outcome: 'imported'; newCount: number; knownCount: number }

const describeBrokenFile = (fileName: string): Failure => ({
  outcome: 'failed',
  reason: `${fileName} cannot be read, so nothing was imported. The file was not changed`,
})

export const readFilesToImport = (draftsText: string | null, threadsText: string | null): FilesToImport | Failure => {
  const saved = readSavedDrafts(draftsText)
  if (saved.outcome === 'broken') return describeBrokenFile(DRAFTS_FILE_NAME)
  const drafts = draftsText === null ? null : saved.drafts
  if (threadsText === null) return { outcome: 'read', drafts, mail: null }
  const fetched = readFetchedMail(threadsText)
  return fetched.outcome === 'failed'
    ? describeBrokenFile(THREADS_FILE_NAME)
    : { outcome: 'read', drafts, mail: fetched.mail }
}

export const chooseMailToImport = (
  { threads, ...details }: FetchedMail,
  lastFetchText: string | null,
  stored: StoredThread[],
): MailToImport => {
  const known = readLastFetch(lastFetchText)
  const isNewerThere = known.outcome === 'read' && Date.parse(known.lastFetch.fetchedAt) > Date.parse(details.fetchedAt)
  if (isNewerThere) return { outcome: 'newer-is-there' }
  const newerIds = stored
    .filter(({ fetchedAt }) => Date.parse(fetchedAt) > Date.parse(details.fetchedAt))
    .map(({ thread }) => thread.id)
  return {
    outcome: 'chosen',
    threads: threads.filter(({ id }) => !newerIds.includes(id)),
    lastFetch: { ...details, threadIds: threads.map(({ id }) => id) },
  }
}

const describePart = (name: string, fileName: string, part: ImportedPart): string => {
  switch (part.outcome) {
    case 'no-file':
      return `${name}: nothing to import, because ${fileName} does not exist.`
    case 'newer-is-there':
      return `${name}: nothing imported, because a later fetch is already in the database.`
    case 'imported':
      return `${name}: ${part.newCount} imported, ${part.knownCount} already in the database.`
  }
}

export const describeImport = ({ drafts, threads }: { drafts: ImportedPart; threads: ImportedPart }): string =>
  [describePart('Drafts', DRAFTS_FILE_NAME, drafts), describePart('Threads', THREADS_FILE_NAME, threads)].join('\n')
