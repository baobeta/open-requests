import { markColleagues } from '@open-requests/core/colleagues'
import { chooseFetchedThreads, nameGmailMailbox } from '@open-requests/core/fetchedMail'
import { FREE_FINDER } from '@open-requests/core/mailboxChoice'
import type { SignedInPerson } from '@open-requests/core/people'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { checkMailbox } from '@open-requests/mailbox/checkMailbox'
import type { People } from '@open-requests/store/people'
import type { ShownMailbox } from './pageServer.ts'

export type PersonMailboxParts = {
  people: Pick<People, 'readConnection' | 'storeOf'>
  settings: Pick<ServerSettings, 'label' | 'firmDomain'>
  readCurrentTime: () => Date
}

export const openPersonMailbox = (
  { personId, address }: SignedInPerson,
  { people, settings, readCurrentTime }: PersonMailboxParts,
): ShownMailbox => {
  const store = people.storeOf(personId)
  const material = { projects: [], files: [], contacts: [], roles: [] }

  const readThreads = async () => {
    const read = await people.readConnection(personId)
    if (read.outcome === 'failed') return read
    if (read.outcome === 'missing' || read.connection.lastFetch === null)
      return {
        outcome: 'read' as const,
        threads: [],
        ownMail: { label: settings.label, fetchedAt: null, leftOutCount: 0, withoutTextCount: 0 },
      }
    const { lastFetch } = read.connection
    const stored = await store.readThreads()
    if (stored.outcome === 'failed') return stored
    const chosen = chooseFetchedThreads(lastFetch, stored.threads)
    return chosen.outcome === 'failed'
      ? chosen
      : {
          ...chosen,
          ownMail: {
            label: lastFetch.label,
            fetchedAt: lastFetch.fetchedAt,
            leftOutCount: lastFetch.leftOutCount,
            withoutTextCount: lastFetch.withoutTextCount,
          },
        }
  }

  return {
    readList: async () => {
      const read = await readThreads()
      if (read.outcome === 'failed') return read
      const mailbox = {
        ...material,
        name: nameGmailMailbox({ ownAddress: address, label: read.ownMail.label }),
        ownMail: read.ownMail,
        readNow: readCurrentTime,
        readThreads: async () => markColleagues(read.threads, settings.firmDomain),
      }
      return checkMailbox(mailbox, FREE_FINDER, { store, readCurrentTime, log: () => {}, areThreadsSaved: true })
    },
    readDrafts: store.readDrafts,
    marks: store,
    projectFiles: material.files,
    contacts: material.contacts,
    roles: material.roles,
  }
}
