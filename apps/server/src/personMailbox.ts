import type { AiFinder } from '@open-requests/core/aiSpending'
import { markColleagues } from '@open-requests/core/colleagues'
import { chooseFetchedThreads, nameGmailMailbox } from '@open-requests/core/fetchedMail'
import { FREE_FINDER } from '@open-requests/core/mailboxChoice'
import { NO_CONNECTION, type SignedInPerson } from '@open-requests/core/people'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { checkMailbox, type CheckParts } from '@open-requests/mailbox/checkMailbox'
import { createFinderWithoutRetries } from '@open-requests/mailbox/finders'
import { createLimitedFinder } from '@open-requests/mailbox/limitedFinder'
import type { HighestPrice, People } from '@open-requests/store/people'
import type { ShownMailbox } from './pageServer.ts'
import type { TakeTurn } from './turns.ts'

export type PersonMailboxParts = {
  people: Pick<People, 'readMailbox' | 'storeOf' | 'spendingOf'>
  settings: Pick<ServerSettings, 'label' | 'firmDomain' | 'keepEmailsDays' | 'aiFinder'>
  readCurrentTime: () => Date
  reportFailure: (description: string) => void
  takeTurn: TakeTurn
  openReservations: Set<HighestPrice>
  makeFinder?: typeof createFinderWithoutRetries
}

export const openPersonMailbox = (
  { personId, address }: SignedInPerson,
  {
    people,
    settings,
    readCurrentTime,
    reportFailure,
    takeTurn,
    openReservations,
    makeFinder = createFinderWithoutRetries,
  }: PersonMailboxParts,
): ShownMailbox => {
  const store = people.storeOf(personId)
  const { keepEmailsDays } = settings
  const material = { projects: [], files: [], contacts: [], roles: [] }

  const readThreads = async () => {
    const read = await people.readMailbox(personId)
    if (read.outcome === 'failed') return read
    if (read.outcome === 'missing') return NO_CONNECTION
    if (read.connection.lastFetch === null)
      return {
        outcome: 'read' as const,
        threads: [],
        ownMail: { label: settings.label, fetchedAt: null, leftOutCount: 0, withoutTextCount: 0, keepEmailsDays },
      }
    const { lastFetch } = read.connection
    const chosen = chooseFetchedThreads(lastFetch, read.threads)
    return chosen.outcome === 'failed'
      ? chosen
      : {
          ...chosen,
          ownMail: {
            label: lastFetch.label,
            fetchedAt: lastFetch.fetchedAt,
            leftOutCount: lastFetch.leftOutCount,
            withoutTextCount: lastFetch.withoutTextCount,
            keepEmailsDays,
          },
        }
  }

  const checkParts: CheckParts = { store, readCurrentTime, log: () => {}, reportFailure, areThreadsSaved: true }

  const checkWith = async (finder: string, parts: CheckParts): ReturnType<ShownMailbox['readList']> => {
    const read = await readThreads()
    if (read.outcome === 'failed') return read
    const mailbox = {
      ...material,
      name: nameGmailMailbox({ ownAddress: address, label: read.ownMail.label }),
      ownMail: read.ownMail,
      readNow: readCurrentTime,
      readThreads: async () => markColleagues(read.threads, settings.firmDomain),
    }
    return checkMailbox(mailbox, finder, parts)
  }

  const checkWithAi = (aiFinder: AiFinder): ReturnType<ShownMailbox['readList']> => {
    const budget = { aiFinder, spending: people.spendingOf(personId), openReservations, readCurrentTime, reportFailure }
    const limited = { ...checkParts, makeFinder: createLimitedFinder(makeFinder, budget) }
    return takeTurn(personId, () => checkWith(aiFinder.finder, limited))
  }

  return {
    readList: () => (settings.aiFinder === null ? checkWith(FREE_FINDER, checkParts) : checkWithAi(settings.aiFinder)),
    readDrafts: store.readDrafts,
    marks: store,
    projectFiles: material.files,
    contacts: material.contacts,
    roles: material.roles,
  }
}
