import type { MailboxState } from '@open-requests/core/accountMessages'
import type { Failure } from '@open-requests/core/commandResult'
import { nameCauseAtGoogle, needsNewSignIn } from '@open-requests/core/googleProblem'
import type { GmailConnection } from '@open-requests/core/people'
import {
  buildFetchWish,
  describeMailbox,
  describeProblemOfFetch,
  forgetOtherLabel,
  MAIL_NOT_SAVED,
  mayFetchNow,
  mustFetchOtherLabel,
  NOT_CONNECTED,
  NOT_FETCHING,
  reportProblemOfFetch,
  SIGN_IN_AGAIN,
  type FetchNotStarted,
  type FetchState,
} from '@open-requests/core/personFetch'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import type { GmailReader } from '@open-requests/gmail/googleClient'
import { readGmail, type Stopped } from '@open-requests/gmail/readGmail'
import type { People } from '@open-requests/store/people'
import { openToken, sealToken } from '@open-requests/store/sealedToken'
import { nameError } from './errorNames.ts'

export type PersonFetchesParts = {
  people: Pick<People, 'readConnection' | 'changeToken' | 'saveLastFetch' | 'storeOf'>
  settings: Pick<ServerSettings, 'label' | 'tokenKey' | 'tokenKeyBefore'>
  createReader: (refreshToken: string) => GmailReader
  pause: (milliseconds: number) => Promise<unknown>
  readCurrentTime: () => Date
  reportFailure: (description: string) => void
}

export type PersonFetches = {
  start: (personId: string) => Promise<{ outcome: 'started' } | FetchNotStarted | Failure>
  describe: (personId: string) => Promise<{ outcome: 'read'; mailbox: MailboxState } | Failure>
  forget: (personId: string) => void
  waitForAll: () => Promise<void>
}

type FetchProblem = { outcome: 'problem'; problem: string; cause: string }
type FetchEnd = { outcome: 'fetched' } | { outcome: 'other-token-is-there' } | Stopped | FetchProblem
type Run = { state: FetchState; stopping: AbortController }

const FETCHED = { outcome: 'fetched' } as const

const notSaved = (cause: string): FetchProblem => ({ outcome: 'problem', problem: MAIL_NOT_SAVED, cause })

export const createPersonFetches = ({
  people,
  settings,
  createReader,
  pause,
  readCurrentTime,
  reportFailure,
}: PersonFetchesParts): PersonFetches => {
  const runs = new Map<string, Run>()
  const running = new Set<Promise<void>>()

  const findConnection = async (personId: string) => {
    const read = await people.readConnection(personId)
    if (read.outcome === 'failed') return read
    return { outcome: 'found' as const, connection: read.outcome === 'read' ? read.connection : null }
  }

  const askForSignIn = async (personId: string, seenToken: string, cause: string): Promise<FetchEnd> => {
    const changed = await people.changeToken(personId, seenToken, { needsSignIn: true })
    if (changed.outcome === 'failed') return notSaved(changed.reason)
    return changed.outcome === 'saved' ? { outcome: 'problem', problem: SIGN_IN_AGAIN, cause } : changed
  }

  const saveMail = async (
    personId: string,
    refreshToken: string,
    seenToken: string,
    signal: AbortSignal,
  ): Promise<FetchEnd> => {
    const wish = buildFetchWish(settings)
    const store = people.storeOf(personId)
    const read = await readGmail(createReader(refreshToken), wish, { pause, signal })
    if (read.outcome === 'stopped') return read
    if (read.outcome === 'failed') return { outcome: 'problem', problem: read.reason, cause: read.reason }
    if (read.outcome === 'refused') {
      const cause = nameCauseAtGoogle(read.problem)
      return needsNewSignIn(read.problem)
        ? askForSignIn(personId, seenToken, cause)
        : { outcome: 'problem', problem: describeProblemOfFetch(read.problem), cause }
    }
    const { threads, hasMore, leftOutCount, withoutTextCount } = read
    const fetchedAt = readCurrentTime().toISOString()
    const savedThreads = await store.saveThreads(threads, fetchedAt)
    if (savedThreads.outcome === 'failed') return notSaved(savedThreads.reason)
    const { query, label } = wish
    const threadIds = threads.map(({ id }) => id)
    const saved = await people.saveLastFetch(personId, {
      fetchedAt,
      query,
      label,
      threadIds,
      hasMore,
      leftOutCount,
      withoutTextCount,
      leftOutIds: [],
      withoutTextOf: {},
    })
    return saved.outcome === 'failed' ? notSaved(saved.reason) : FETCHED
  }

  const fetchWith = async (
    personId: string,
    { sealedToken }: GmailConnection,
    signal: AbortSignal,
  ): Promise<FetchEnd> => {
    const opened = openToken(sealedToken, personId, settings)
    if (opened.outcome === 'failed') return askForSignIn(personId, sealedToken, opened.reason)
    if (!opened.mustBeSealedAgain) return saveMail(personId, opened.token, sealedToken, signal)
    const newSealedToken = sealToken(opened.token, personId, settings.tokenKey)
    const changed = await people.changeToken(personId, sealedToken, { sealedToken: newSealedToken })
    if (changed.outcome === 'failed') return notSaved(changed.reason)
    return changed.outcome === 'saved' ? saveMail(personId, opened.token, newSealedToken, signal) : changed
  }

  const fetchWithNewestToken = async (
    personId: string,
    connection: GmailConnection,
    signal: AbortSignal,
  ): Promise<FetchEnd> => {
    const end = await fetchWith(personId, connection, signal)
    if (end.outcome !== 'other-token-is-there') return end
    const found = await findConnection(personId)
    if (found.outcome === 'failed') return notSaved(found.reason)
    return found.connection === null ? end : fetchWithNewestToken(personId, found.connection, signal)
  }

  const run = async (personId: string, connection: GmailConnection, ownRun: Run): Promise<void> => {
    const { state, stopping } = ownRun
    const end = await fetchWithNewestToken(personId, connection, stopping.signal).catch((error: unknown) =>
      notSaved(nameError(error)),
    )
    if (runs.get(personId) !== ownRun) return
    const problem = end.outcome === 'problem' ? end.problem : null
    runs.set(personId, { stopping, state: { ...state, isFetching: false, problem } })
    if (end.outcome === 'problem') reportFailure(reportProblemOfFetch(end.cause))
  }

  const start: PersonFetches['start'] = async (personId) => {
    const found = await findConnection(personId)
    if (found.outcome === 'failed') return found
    const { connection } = found
    if (connection === null) return NOT_CONNECTED
    const now = readCurrentTime()
    const decision = mayFetchNow(forgetOtherLabel(connection, settings), runs.get(personId)?.state ?? NOT_FETCHING, now)
    if (decision.outcome === 'not-started') return decision
    const ownRun: Run = {
      state: { isFetching: true, problem: null, startedAt: now.toISOString() },
      stopping: new AbortController(),
    }
    runs.set(personId, ownRun)
    const fetching = run(personId, connection, ownRun).finally(() => running.delete(fetching))
    running.add(fetching)
    return { outcome: 'started' }
  }

  const readState = (personId: string): FetchState => runs.get(personId)?.state ?? NOT_FETCHING

  return {
    start,
    describe: async (personId) => {
      const state = readState(personId)
      const found = await findConnection(personId)
      if (found.outcome === 'failed') return found
      const { connection } = found
      const isStarted =
        connection !== null &&
        mustFetchOtherLabel(connection, settings) &&
        (await start(personId)).outcome === 'started'
      return {
        outcome: 'read',
        mailbox: describeMailbox(connection, isStarted ? readState(personId) : state, readCurrentTime()),
      }
    },
    forget: (personId) => {
      runs.get(personId)?.stopping.abort()
      runs.delete(personId)
    },
    waitForAll: async () => {
      await Promise.all(running)
    },
  }
}
