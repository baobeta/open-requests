import type { ReadFailure } from './commandResult.ts'
import type { Thread } from './mail.ts'
import type { StoredThread } from './threadChecks.ts'

const NOT_COMPLETE: ReadFailure = {
  outcome: 'failed',
  mustFetchAgain: true,
  reason: 'Some of your fetched emails are missing in the database. Check for new email to fetch them again',
}

export const chooseFetchedThreads = (
  { threadIds }: { threadIds: string[] },
  stored: StoredThread[],
): { outcome: 'read'; threads: Thread[] } | ReadFailure => {
  const threadsById = new Map(stored.map(({ thread }) => [thread.id, thread]))
  const threads = threadIds.flatMap((id) => threadsById.get(id) ?? [])
  return threads.length === threadIds.length ? { outcome: 'read', threads } : NOT_COMPLETE
}

export const nameGmailMailbox = ({ ownAddress, label }: { ownAddress: string; label: string }): string =>
  `Gmail of ${ownAddress}, label ${label}`
