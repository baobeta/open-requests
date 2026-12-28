import type { FetchStart, MailboxState } from '@open-requests/core/accountMessages'
import type { Failure } from '@open-requests/core/commandResult'
import type { GmailConnection } from '@open-requests/core/people'
import {
  describeCheck,
  describeMailbox,
  forgetOtherLabel,
  mayFetchNow,
  mustFetchOtherLabel,
  NOT_CONNECTED,
  planAfterSignIn,
  type FetchState,
} from '@open-requests/core/personFetch'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import type { Jobs } from '@open-requests/store/jobs'
import type { People } from '@open-requests/store/people'
import type { Saved } from '@open-requests/store/store'
import type { Checks } from '@open-requests/sync/startChecks'

export type PersonChecksParts = {
  people: Pick<People, 'readConnection'>
  jobs: Pick<Jobs, 'planJob' | 'readJob'>
  settings: Pick<ServerSettings, 'label' | 'checkEveryMinutes'>
  checks: Pick<Checks, 'wake'>
  readCurrentTime: () => Date
}

export type PersonChecks = {
  start: (personId: string) => Promise<FetchStart | Failure>
  planAfterSignIn: (personId: string) => Promise<Saved | Failure>
  describe: (personId: string) => Promise<{ outcome: 'read'; mailbox: MailboxState } | Failure>
}

type Known = { outcome: 'known'; connection: GmailConnection | null; state: FetchState; now: Date }

export const createPersonChecks = ({
  people,
  jobs,
  settings,
  checks,
  readCurrentTime,
}: PersonChecksParts): PersonChecks => {
  const readKnown = async (personId: string): Promise<Known | Failure> => {
    const planned = await jobs.readJob(personId)
    if (planned.outcome === 'failed') return planned
    const connected = await people.readConnection(personId)
    if (connected.outcome === 'failed') return connected
    const now = readCurrentTime()
    return {
      outcome: 'known',
      connection: connected.outcome === 'read' ? connected.connection : null,
      state: describeCheck(planned.outcome === 'read' ? planned.job : null, now),
      now,
    }
  }

  const plan = async (personId: string, wish: Parameters<Jobs['planJob']>[1]): Promise<Saved | Failure> => {
    const planned = await jobs.planJob(personId, wish)
    if (planned.outcome === 'saved') checks.wake()
    return planned
  }

  const startWhenAllowed = async (personId: string, known: Known): Promise<FetchStart | Failure> => {
    const { connection, state, now } = known
    if (connection === null) return NOT_CONNECTED
    const decision = mayFetchNow(forgetOtherLabel(connection, settings), state, now)
    if (decision.outcome === 'not-started') return decision
    const planned = await plan(personId, { dueAt: now.toISOString(), isAskedByPerson: true })
    return planned.outcome === 'saved' ? { outcome: 'started' } : planned
  }

  return {
    start: async (personId) => {
      const known = await readKnown(personId)
      return known.outcome === 'failed' ? known : startWhenAllowed(personId, known)
    },
    planAfterSignIn: async (personId) => {
      const known = await readKnown(personId)
      if (known.outcome === 'failed') return known
      const { connection, state, now } = known
      return connection === null
        ? { outcome: 'saved' }
        : plan(personId, planAfterSignIn(connection, state, settings, now))
    },
    describe: async (personId) => {
      const known = await readKnown(personId)
      if (known.outcome === 'failed') return known
      const { connection, state, now } = known
      const isStarted =
        connection !== null &&
        mustFetchOtherLabel(connection, settings) &&
        (await startWhenAllowed(personId, known)).outcome === 'started'
      const shownState = isStarted ? { ...state, isFetching: true, problem: null } : state
      return { outcome: 'read', mailbox: describeMailbox(connection, shownState, now) }
    },
  }
}
