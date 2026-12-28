import type { Failure } from '@open-requests/core/commandResult'
import { nameGmailMailbox, readFetchedMail } from '@open-requests/core/fetchedMail'
import type { MailboxKind } from '@open-requests/core/mailboxChoice'
import { inventedMailbox, type Mailbox } from './mailbox.ts'
import { readMailFile, THREADS_FILE } from '@open-requests/files/mailFiles'

export type OpenedMailbox = { outcome: 'opened'; mailbox: Mailbox } | Failure

const openFetchedMailbox = async (threadsFile: string): Promise<OpenedMailbox> => {
  const saved = readFetchedMail(await readMailFile(threadsFile))
  if (saved.outcome === 'failed') return saved
  return {
    outcome: 'opened',
    mailbox: {
      name: nameGmailMailbox(saved.mail),
      isOwnMail: true,
      projects: [],
      files: [],
      contacts: [],
      roles: [],
      readNow: () => new Date(),
      readThreads: async () => saved.mail.threads,
    },
  }
}

export const openMailbox = async (kind: MailboxKind, threadsFile = THREADS_FILE): Promise<OpenedMailbox> =>
  kind === 'fetched' ? openFetchedMailbox(threadsFile) : { outcome: 'opened', mailbox: inventedMailbox }
