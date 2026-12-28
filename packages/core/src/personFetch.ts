import type { MailboxState } from './accountMessages.ts'
import { buildLabelQuery, HIGHEST_THREAD_LIMIT } from './gmailFetch.ts'
import { findKindOfProblem, type GoogleProblem, type KindOfProblem } from './googleProblem.ts'
import type { GmailConnection } from './people.ts'
import type { ServerSettings } from './serverSettings.ts'
import { countOf } from './wording.ts'

export type FetchState = Pick<MailboxState, 'isFetching' | 'problem'> & { startedAt: string | null }

export type FetchNotStarted = { outcome: 'not-started'; reason: string }

export type FetchDecision = { outcome: 'allowed' } | FetchNotStarted

type KnownConnection = Pick<GmailConnection, 'needsSignIn' | 'lastFetch'>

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

const isLessThanMinutesAgo = (time: string | null, shortestMinutes: number, now: Date): boolean => {
  if (time === null) return false
  const minutes = (now.getTime() - Date.parse(time)) / MILLISECONDS_PER_MINUTE
  return minutes >= 0 && minutes < shortestMinutes
}

const hasSignedInSince = (startedAt: string | null, grantedAt: string): boolean =>
  startedAt !== null && Date.parse(grantedAt) > Date.parse(startedAt)

export const mayFetchNow = (
  { needsSignIn, lastFetch, grantedAt }: KnownConnection & Pick<GmailConnection, 'grantedAt'>,
  { isFetching, startedAt }: FetchState,
  now: Date,
): FetchDecision => {
  if (isFetching) return notStarted('Your emails are already being fetched')
  if (needsSignIn) return NOT_CONNECTED
  if (isLessThanMinutesAgo(lastFetch?.fetchedAt ?? null, SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES, now))
    return notStarted(
      `Your emails were fetched less than ${SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES} minutes ago. Try again a little later`,
    )
  return isLessThanMinutesAgo(startedAt, SHORTEST_TIME_BETWEEN_STARTS_IN_MINUTES, now) &&
    !hasSignedInSince(startedAt, grantedAt)
    ? notStarted(
        `The last try was less than ${countOf(SHORTEST_TIME_BETWEEN_STARTS_IN_MINUTES, 'minute')} ago. Try again a little later`,
      )
    : { outcome: 'allowed' }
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

export const describeMailbox = (connection: KnownConnection | null, state: FetchState): MailboxState => ({
  isFetching: state.isFetching,
  problem: state.problem,
  fetchedAt: connection?.lastFetch?.fetchedAt ?? null,
  hasMore: connection?.lastFetch?.hasMore ?? false,
  leftOutCount: connection?.lastFetch?.leftOutCount ?? 0,
  needsSignIn: connection?.needsSignIn ?? true,
})

export const describeProblemOfFetch = (problem: GoogleProblem): string => WORDS_OF_PROBLEMS[findKindOfProblem(problem)]

export const reportProblemOfFetch = (cause: string): string => `A fetch failed (${cause})`
