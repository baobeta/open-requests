import type { MailboxState } from './accountMessages.ts'
import { buildLabelQuery, HIGHEST_THREAD_LIMIT } from './gmailFetch.ts'
import { findKindOfProblem, type GoogleProblem, type KindOfProblem } from './googleProblem.ts'
import type { FetchOfPerson, GmailConnection } from './people.ts'
import type { ServerSettings } from './serverSettings.ts'
import type { MergedList } from './gmailChanges.ts'
import { countOf } from './wording.ts'

export type FetchState = Pick<MailboxState, 'isFetching' | 'problem'> & { startedAt: string | null }

export type FetchNotStarted = { outcome: 'not-started'; reason: string }

export type FetchDecision = { outcome: 'allowed' } | FetchNotStarted

type KnownConnection = Pick<GmailConnection, 'needsSignIn' | 'lastFetch'>

type DatedConnection = KnownConnection & Pick<GmailConnection, 'grantedAt'>

type FetchWait = { until: string; reason: string }

export const SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES = 5
export const SHORTEST_TIME_BETWEEN_STARTS_IN_MINUTES = 1
export const NOT_FETCHING: FetchState = { isFetching: false, problem: null, startedAt: null }

export const SIGN_IN_AGAIN = 'Google no longer accepts the saved sign-in. Sign in again'
export const MAIL_NOT_SAVED = 'The emails could not be fetched and saved. Try again later'

const MILLISECONDS_PER_MINUTE = 60_000

const WORDS_OF_PROBLEMS: Record<KindOfProblem, string> = {
  'too-fast': 'Google limits how many emails can be read per minute. Try again in a few minutes',
  client: 'Google does not accept this tool at the moment. Tell the person who runs this tool',
  disabled: 'Gmail is not enabled for this tool. Tell the person who runs this tool',
  firm: 'Your firm does not allow this tool to read Gmail. Ask the administrator of your Google accounts',
  'sign-in': SIGN_IN_AGAIN,
  unreachable: 'Google could not be reached or did not answer as expected. Try again later',
}

const notStarted = (reason: string): FetchNotStarted => ({ outcome: 'not-started', reason })

export const NOT_CONNECTED = notStarted(SIGN_IN_AGAIN)

const buildWait = (time: string, minutes: number, reason: string): FetchWait & { since: string } => ({
  since: time,
  until: new Date(Date.parse(time) + minutes * MILLISECONDS_PER_MINUTE).toISOString(),
  reason,
})

const hasSignedInSince = (startedAt: string | null, grantedAt: string): boolean =>
  startedAt !== null && Date.parse(grantedAt) > Date.parse(startedAt)

const findWait = (
  { lastFetch, grantedAt }: DatedConnection,
  { startedAt }: FetchState,
  now: Date,
): FetchWait | undefined => {
  const waits = [
    ...(lastFetch === null
      ? []
      : [
          buildWait(
            lastFetch.fetchedAt,
            SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES,
            `Your emails were fetched less than ${SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES} minutes ago. Try again a little later`,
          ),
        ]),
    ...(startedAt === null || hasSignedInSince(startedAt, grantedAt)
      ? []
      : [
          buildWait(
            startedAt,
            SHORTEST_TIME_BETWEEN_STARTS_IN_MINUTES,
            `The last try was less than ${countOf(SHORTEST_TIME_BETWEEN_STARTS_IN_MINUTES, 'minute')} ago. Try again a little later`,
          ),
        ]),
  ]
  return waits
    .filter(({ since, until }) => Date.parse(since) <= now.getTime() && now.getTime() < Date.parse(until))
    .toSorted((first, second) => Date.parse(second.until) - Date.parse(first.until))[0]
}

export const mayFetchNow = (connection: DatedConnection, state: FetchState, now: Date): FetchDecision => {
  if (state.isFetching) return notStarted('Your emails are already being fetched')
  if (connection.needsSignIn) return NOT_CONNECTED
  const wait = findWait(connection, state, now)
  return wait ? notStarted(wait.reason) : { outcome: 'allowed' }
}

type LabelSetting = Pick<ServerSettings, 'label'>

export const mustFetchOtherLabel = ({ lastFetch }: KnownConnection, { label }: LabelSetting): boolean =>
  lastFetch !== null && lastFetch.label !== label

export const forgetOtherLabel = <Connection extends KnownConnection>(
  connection: Connection,
  settings: LabelSetting,
): Connection => (mustFetchOtherLabel(connection, settings) ? { ...connection, lastFetch: null } : connection)

export const buildFetchWish = ({ label }: LabelSetting): { query: string; label: string; limit: number } => ({
  query: buildLabelQuery(label),
  label,
  limit: HIGHEST_THREAD_LIMIT,
})

export const describeFetch = (
  { threadIds, hasMore, leftOutCount, withoutTextCount, leftOutIds, withoutTextOf }: MergedList,
  { query, label }: Pick<FetchOfPerson, 'query' | 'label'>,
  fetchedAt: string,
): FetchOfPerson => ({
  fetchedAt,
  query,
  label,
  threadIds,
  hasMore,
  leftOutCount,
  withoutTextCount,
  leftOutIds,
  withoutTextOf,
})

export const describeMailbox = (connection: DatedConnection | null, state: FetchState, now: Date): MailboxState => ({
  isFetching: state.isFetching,
  problem: state.problem,
  fetchedAt: connection?.lastFetch?.fetchedAt ?? null,
  hasMore: connection?.lastFetch?.hasMore ?? false,
  leftOutCount: connection?.lastFetch?.leftOutCount ?? 0,
  needsSignIn: connection?.needsSignIn ?? true,
  nextFetchAt: (connection && findWait(connection, state, now)?.until) ?? null,
})

export const describeProblemOfFetch = (problem: GoogleProblem): string => WORDS_OF_PROBLEMS[findKindOfProblem(problem)]

export const reportProblemOfFetch = (cause: string): string => `A fetch failed (${cause})`
