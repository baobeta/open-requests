import type { MailboxState } from './accountMessages.ts'
import { buildLabelQuery, EVERY_THREAD_IS_GONE, HIGHEST_THREAD_LIMIT, UNKNOWN_GMAIL_ANSWER } from './gmailFetch.ts'
import { planFirstCheck, type JobState, type ProblemOfCheck } from './mailboxCheck.ts'
import type { FetchOfPerson, GmailConnection } from './people.ts'
import type { ServerSettings } from './serverSettings.ts'
import type { MergedList } from './gmailChanges.ts'
import { countOf } from './wording.ts'

export type FetchState = Pick<MailboxState, 'isFetching' | 'isPlanned' | 'problem'> & { lastFailedTryAt: string | null }

export type FetchNotStarted = { outcome: 'not-started'; reason: string }

export type FetchDecision = { outcome: 'allowed' } | FetchNotStarted

type KnownConnection = Pick<GmailConnection, 'needsSignIn' | 'lastFetch'>

type DatedConnection = KnownConnection & Pick<GmailConnection, 'grantedAt'>

type FetchWait = { until: string; reason: string }

export const SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES = 5
export const SHORTEST_TIME_BETWEEN_STARTS_IN_MINUTES = 1
export const NOT_FETCHING: FetchState = { isFetching: false, isPlanned: true, problem: null, lastFailedTryAt: null }

export const SIGN_IN_AGAIN = 'Google no longer accepts the saved sign-in. Sign in again'
const MAIL_NOT_SAVED = 'The emails could not be fetched and saved. Try again later'

export const CHECK_NOT_STARTED =
  'The check has not started yet. If this message stays, tell the person who runs this tool that the emails are not being checked'

const WHOLE_INTERVAL = 1
const LONGEST_WAIT_FOR_START_IN_MINUTES = 5
const NOT_WAITING = -1
const MILLISECONDS_PER_MINUTE = 60_000

const WORDS_OF_PROBLEMS: Record<ProblemOfCheck, string> = {
  'too-fast': 'Google limits how many emails can be read per minute. Try again in a few minutes',
  client: 'Google does not accept this tool at the moment. Tell the person who runs this tool',
  disabled: 'Gmail is not enabled for this tool. Tell the person who runs this tool',
  firm: 'Your firm does not allow this tool to read Gmail. Ask the administrator of your Google accounts',
  'sign-in': SIGN_IN_AGAIN,
  unreachable: 'Google could not be reached or did not answer as expected. Try again later',
  'unknown-answer': UNKNOWN_GMAIL_ANSWER.reason,
  'emails-gone': EVERY_THREAD_IS_GONE.reason,
  'too-slow': 'Reading your emails took too long. Try again later',
  database: MAIL_NOT_SAVED,
  unexpected: MAIL_NOT_SAVED,
}

const notStarted = (reason: string): FetchNotStarted => ({ outcome: 'not-started', reason })

export const NOT_CONNECTED = notStarted(SIGN_IN_AGAIN)

const minutesSince = (time: string, now: Date): number => (now.getTime() - Date.parse(time)) / MILLISECONDS_PER_MINUTE

export const describeCheck = (job: JobState | null, now: Date): FetchState => {
  if (job === null) return NOT_FETCHING
  const { dueAt, lockedUntil, isAskedByPerson, lastProblem, lastTriedAt } = job
  const lastFailedTryAt = lastProblem === null ? null : lastTriedAt
  const isRunning = lockedUntil !== null && minutesSince(lockedUntil, now) < 0
  const readyAt = lockedUntil ?? dueAt
  const isPlanned = readyAt !== null
  const minutesWaited = isRunning || readyAt === null ? NOT_WAITING : minutesSince(readyAt, now)
  if (minutesWaited >= LONGEST_WAIT_FOR_START_IN_MINUTES)
    return { isFetching: false, isPlanned, problem: CHECK_NOT_STARTED, lastFailedTryAt }
  const isFetching = isRunning || (isAskedByPerson && minutesWaited >= 0)
  return {
    isFetching,
    isPlanned,
    problem: isFetching || lastProblem === null ? null : WORDS_OF_PROBLEMS[lastProblem],
    lastFailedTryAt,
  }
}

const buildWait = (time: string, minutes: number, reason: string): FetchWait & { since: string } => ({
  since: time,
  until: new Date(Date.parse(time) + minutes * MILLISECONDS_PER_MINUTE).toISOString(),
  reason,
})

const hasSignedInSince = (time: string | null, grantedAt: string): boolean =>
  time !== null && Date.parse(grantedAt) > Date.parse(time)

const findWait = (
  { lastFetch, grantedAt }: DatedConnection,
  { lastFailedTryAt }: FetchState,
  now: Date,
): FetchWait | undefined => {
  const waits = [
    ...(lastFetch === null
      ? []
      : [
          buildWait(
            lastFetch.fetchedAt,
            SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES,
            `Your emails were checked less than ${SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES} minutes ago. Try again a little later`,
          ),
        ]),
    ...(lastFailedTryAt === null || hasSignedInSince(lastFailedTryAt, grantedAt)
      ? []
      : [
          buildWait(
            lastFailedTryAt,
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
  if (state.isFetching) return notStarted('Your emails are being checked already')
  if (connection.needsSignIn) return NOT_CONNECTED
  if (state.problem === CHECK_NOT_STARTED) return notStarted(CHECK_NOT_STARTED)
  const wait = findWait(connection, state, now)
  return wait ? notStarted(wait.reason) : { outcome: 'allowed' }
}

type LabelSetting = Pick<ServerSettings, 'label'>

export const mustStartForOtherLabel = (
  connection: DatedConnection,
  state: FetchState,
  { label }: LabelSetting,
  now: Date,
): boolean =>
  connection.lastFetch !== null &&
  connection.lastFetch.label !== label &&
  mayFetchNow(connection, state, now).outcome === 'allowed'

export const showStartedCheck = (state: FetchState): FetchState => ({
  ...state,
  isFetching: true,
  isPlanned: true,
  problem: null,
})

export const planAfterSignIn = (
  connection: DatedConnection,
  state: FetchState,
  settings: Pick<ServerSettings, 'checkEveryMinutes'>,
  now: Date,
): { dueAt: string; isAskedByPerson: boolean } =>
  mayFetchNow(connection, state, now).outcome === 'allowed'
    ? { dueAt: now.toISOString(), isAskedByPerson: true }
    : { dueAt: planFirstCheck(settings, WHOLE_INTERVAL, now), isAskedByPerson: false }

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
  isPlanned: state.isPlanned,
  problem: state.problem,
  fetchedAt: connection?.lastFetch?.fetchedAt ?? null,
  hasMore: connection?.lastFetch?.hasMore ?? false,
  leftOutCount: connection?.lastFetch?.leftOutCount ?? 0,
  needsSignIn: connection?.needsSignIn ?? true,
  nextFetchAt: (connection && findWait(connection, state, now)?.until) ?? null,
})
