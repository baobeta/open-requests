import type { Failure } from '@open-requests/core/commandResult'
import { chooseFetchedThreads, nameGmailMailbox, readLastFetch } from '@open-requests/core/fetchedMail'
import { GMAIL_NEEDS_SIGN_IN, type MailboxKind } from '@open-requests/core/mailboxChoice'
import { LAST_FETCH_FILE, readMailFile } from '@open-requests/files/mailFiles'
import type { Store } from '@open-requests/store/store'
import { inventedMailbox, type Mailbox } from './mailbox.ts'

export type OpenedMailbox = { outcome: 'opened'; mailbox: Mailbox } | Failure

const openFetchedMailbox = async (store: Store, lastFetchFile: string): Promise<OpenedMailbox> => {
  const saved = readLastFetch(await readMailFile(lastFetchFile))
  if (saved.outcome === 'failed') return saved
  const stored = await store.readThreads()
  if (stored.outcome === 'failed') return stored
  const fetched = chooseFetchedThreads(saved.lastFetch, stored.threads)
  if (fetched.outcome === 'failed') return fetched
  return {
    outcome: 'opened',
    mailbox: {
      name: nameGmailMailbox(saved.lastFetch),
      isOwnMail: true,
      projects: [],
      files: [],
      contacts: [],
      roles: [],
      readNow: () => new Date(),
      readThreads: async () => fetched.threads,
    },
  }
}

export const openMailbox = async (
  kind: MailboxKind,
  store: Store,
  lastFetchFile = LAST_FETCH_FILE,
): Promise<OpenedMailbox> => {
  switch (kind) {
    case 'invented':
      return { outcome: 'opened', mailbox: inventedMailbox }
    case 'fetched':
      return openFetchedMailbox(store, lastFetchFile)
    case 'gmail':
      return GMAIL_NEEDS_SIGN_IN
  }
}
