import type { MailboxState } from './accountMessages.ts'
import { buildLabelQuery, HIGHEST_THREAD_LIMIT } from './gmailFetch.ts'
import { findKindOfProblem, type GoogleProblem, type KindOfProblem } from './googleProblem.ts'
import type { GmailConnection } from './people.ts'
import type { ServerSettings } from './serverSettings.ts'

export type FetchState = Pick<MailboxState, 'isFetching' | 'problem'>

export type FetchNotStarted = { outcome: 'not-started'; reason: string }

export type FetchDecision = { outcome: 'allowed' } | FetchNotStarted

type KnownConnection = Pick<GmailConnection, 'needsSignIn' | 'lastFetch'>

export const SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES = 5
export const NOT_FETCHING: FetchState = { isFetching: false, problem: null }
export const FETCHING: FetchState = { isFetching: true, problem: null }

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

const isTooSoon = ({ lastFetch }: KnownConnection, now: Date): boolean => {
  if (lastFetch === null) return false
  const minutes = (now.getTime() - Date.parse(lastFetch.fetchedAt)) / MILLISECONDS_PER_MINUTE
  return minutes >= 0 && minutes < SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES
}

export const mayFetchNow = (connection: KnownConnection, isFetching: boolean, now: Date): FetchDecision => {
  if (isFetching) return notStarted('Your emails are already being fetched')
  if (connection.needsSignIn) return NOT_CONNECTED
  return isTooSoon(connection, now)
    ? notStarted(
        `Your emails were fetched less than ${SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES} minutes ago. Try again a little later`,
      )
    : { outcome: 'allowed' }
}

export const buildFetchWish = ({
  label,
}: Pick<ServerSettings, 'label'>): { query: string; label: string; limit: number } => ({
  query: buildLabelQuery(label),
  label,
  limit: HIGHEST_THREAD_LIMIT,
})

export const describeMailbox = (connection: KnownConnection | null, state: FetchState): MailboxState => ({
  ...state,
  fetchedAt: connection?.lastFetch?.fetchedAt ?? null,
  hasMore: connection?.lastFetch?.hasMore ?? false,
  needsSignIn: connection?.needsSignIn ?? true,
})

export const describeProblemOfFetch = (problem: GoogleProblem): string => WORDS_OF_PROBLEMS[findKindOfProblem(problem)]

export const reportProblemOfFetch = (cause: string): string => `A fetch failed (${cause})`
