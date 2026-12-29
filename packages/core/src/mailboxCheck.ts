import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { buildLabelQuery, EVERY_THREAD_IS_GONE } from './gmailFetch.ts'
import { findKindOfProblem, type GoogleProblem } from './googleProblem.ts'
import type { FetchOfPerson, GmailConnection } from './people.ts'
import type { ServerSettings } from './serverSettings.ts'
import { decideSignIn } from './signIn.ts'
import { countOf } from './wording.ts'

const problemOfCheckSchema = z.enum([
  'too-fast',
  'client',
  'disabled',
  'firm',
  'sign-in',
  'unreachable',
  'unknown-answer',
  'emails-gone',
  'too-slow',
  'database',
  'unexpected',
])

export type ProblemOfCheck = z.infer<typeof problemOfCheckSchema>

export type JobState = {
  dueAt: string | null
  lockedUntil: string | null
  isAskedByPerson: boolean
  lastProblem: ProblemOfCheck | null
  lastTriedAt: string | null
}

export type EndOfCheck =
  | { outcome: 'checked' }
  | { outcome: 'not-allowed' }
  | { outcome: 'token-replaced' }
  | { outcome: 'job-lost' }
  | { outcome: 'interrupted' }
  | { outcome: 'problem'; problem: ProblemOfCheck }
  | Failure

export type CheckPlan = { outcome: 'planned'; dueAt: string } | { outcome: 'not-planned' }

export type PlanAfterProblem = { tries: number; dueAt: string | null }

export type KindOfFetch = { kind: 'full' } | { kind: 'changes'; historyId: string; lastFetch: FetchOfPerson }

type IntervalSetting = Pick<ServerSettings, 'checkEveryMinutes'>

type CheckedPerson = { address: string; lastOpenedAt: string } & Pick<GmailConnection, 'needsSignIn'>

type KnownMailbox = {
  lastFetch: FetchOfPerson | null
  historyId: string | null
  fullFetchAt: string | null
  storedIds: string[]
}

export const LONGEST_CHECK_IN_MINUTES = 8

const LOCK_OF_A_JOB_IN_MINUTES = 10
const PAUSES_BEFORE_NEXT_TRY_IN_MINUTES = [1, 2, 4, 8, 16]
const PROBLEMS_THAT_ONLY_A_PERSON_CAN_SOLVE: ProblemOfCheck[] = ['sign-in', 'firm', 'client', 'disabled']
const DAYS_OF_CHECKS_AFTER_A_VISIT = 14
const DAYS_BETWEEN_FULL_FETCHES = 7
const SHORTEST_PAUSE_OF_WORKER_IN_MILLISECONDS = 1_000
const MINUTES_PER_HOUR = 60
const MILLISECONDS_PER_MINUTE = 60_000
const MILLISECONDS_PER_DAY = 24 * 60 * MILLISECONDS_PER_MINUTE

const FULL_FETCH: KindOfFetch = { kind: 'full' }
const NOT_PLANNED: CheckPlan = { outcome: 'not-planned' }

const addMinutes = (now: Date, minutes: number): string =>
  new Date(now.getTime() + minutes * MILLISECONDS_PER_MINUTE).toISOString()

export const lockJob = (now: Date): string => addMinutes(now, LOCK_OF_A_JOB_IN_MINUTES)

const planIn = (minutes: number, now: Date): CheckPlan => ({ outcome: 'planned', dueAt: addMinutes(now, minutes) })

const readDueTime = (plan: CheckPlan): string | null => (plan.outcome === 'planned' ? plan.dueAt : null)

const canPass = (problem: ProblemOfCheck): boolean => !PROBLEMS_THAT_ONLY_A_PERSON_CAN_SOLVE.includes(problem)

export const readStoredProblem = (stored: string | null): ProblemOfCheck | null =>
  stored === null ? null : (problemOfCheckSchema.safeParse(stored).data ?? 'unexpected')

export const findEarliestVisit = (now: Date): string =>
  new Date(now.getTime() - DAYS_OF_CHECKS_AFTER_A_VISIT * MILLISECONDS_PER_DAY).toISOString()

const comesToThePage = (lastOpenedAt: string, now: Date): boolean =>
  Date.parse(lastOpenedAt) > Date.parse(findEarliestVisit(now))

const describeInterval = (minutes: number): string => {
  const isInHours = minutes % MINUTES_PER_HOUR === 0
  const [amount, unit] = isInHours ? [minutes / MINUTES_PER_HOUR, 'hour'] : [minutes, 'minute']
  return amount === 1 ? unit : countOf(amount, unit)
}

export const describeBackgroundChecks = ({ checkEveryMinutes }: IntervalSetting): string =>
  `Your emails are checked every ${describeInterval(checkEveryMinutes)} in the background, also after you sign out. This stops when you delete your emails here, or after ${countOf(DAYS_OF_CHECKS_AFTER_A_VISIT, 'day')} without a sign-in.`

export const planNextTry = (earlierTries: number, problem: ProblemOfCheck, now: Date): CheckPlan => {
  const pause = PAUSES_BEFORE_NEXT_TRY_IN_MINUTES[earlierTries]
  return pause === undefined || !canPass(problem) ? NOT_PLANNED : planIn(pause, now)
}

export const planNextCheck = ({ checkEveryMinutes }: IntervalSetting, lastOpenedAt: string, now: Date): CheckPlan =>
  comesToThePage(lastOpenedAt, now) ? planIn(checkEveryMinutes, now) : NOT_PLANNED

export const planFirstCheck = (
  { checkEveryMinutes }: IntervalSetting,
  offsetFromZeroToOne: number,
  now: Date,
): string => addMinutes(now, checkEveryMinutes * offsetFromZeroToOne)

export const planAfterProblem = (
  { tries, problem }: { tries: number; problem: ProblemOfCheck },
  settings: IntervalSetting,
  lastOpenedAt: string,
  now: Date,
): PlanAfterProblem => {
  const nextTry = planNextTry(tries, problem, now)
  const usesNextCheck = nextTry.outcome === 'not-planned' && canPass(problem)
  return {
    tries: tries + 1,
    dueAt: readDueTime(usesNextCheck ? planNextCheck(settings, lastOpenedAt, now) : nextTry),
  }
}

export const findNextCheck = (settings: IntervalSetting, lastOpenedAt: string, now: Date): string | null =>
  readDueTime(planNextCheck(settings, lastOpenedAt, now))

export const mayCheckMailbox = (
  { address, lastOpenedAt, needsSignIn }: CheckedPerson,
  settings: Pick<ServerSettings, 'signInAddresses'>,
  now: Date,
): boolean =>
  !needsSignIn && comesToThePage(lastOpenedAt, now) && decideSignIn({ address }, settings).outcome === 'allowed'

export const planAfterNewSignIn = (now: Date): string => now.toISOString()

const isRecentFullFetch = (fullFetchAt: string, now: Date): boolean => {
  const age = now.getTime() - Date.parse(fullFetchAt)
  return age >= 0 && age < DAYS_BETWEEN_FULL_FETCHES * MILLISECONDS_PER_DAY
}

export const chooseKindOfFetch = (
  { lastFetch, historyId, fullFetchAt, storedIds }: KnownMailbox,
  { label }: Pick<ServerSettings, 'label'>,
  now: Date,
): KindOfFetch => {
  if (lastFetch === null || historyId === null || fullFetchAt === null) return FULL_FETCH
  const isSameQuestion = lastFetch.query === buildLabelQuery(label)
  const hasEveryThread = lastFetch.threadIds.every((id) => storedIds.includes(id))
  return isSameQuestion && hasEveryThread && isRecentFullFetch(fullFetchAt, now)
    ? { kind: 'changes', historyId, lastFetch }
    : FULL_FETCH
}

type EndOfChanges = { outcome: 'read' | 'too-old' | 'failed' | 'refused' | 'stopped' }

type EndWithoutChanges<End> = Extract<End, { outcome: 'too-old' | 'failed' }>

export const mustReadEverything = <End extends EndOfChanges>(end: End): end is EndWithoutChanges<End> =>
  end.outcome === 'too-old' || end.outcome === 'failed'

export const findLateSince = ({ checkEveryMinutes }: IntervalSetting, now: Date): string =>
  addMinutes(now, -checkEveryMinutes)

export const chooseWorkerPause = (nextDueAt: string | null, longestPause: number, now: Date): number => {
  const untilNextCheck = nextDueAt === null ? longestPause : Date.parse(nextDueAt) - now.getTime()
  return Math.max(SHORTEST_PAUSE_OF_WORKER_IN_MILLISECONDS, Math.min(longestPause, untilNextCheck))
}

export const nameProblemOfCheck = (
  end: { outcome: 'refused'; problem: GoogleProblem } | { outcome: 'stopped' } | Failure,
): ProblemOfCheck => {
  switch (end.outcome) {
    case 'refused':
      return findKindOfProblem(end.problem)
    case 'stopped':
      return 'too-slow'
    case 'failed':
      return end.reason === EVERY_THREAD_IS_GONE.reason ? 'emails-gone' : 'unknown-answer'
  }
}

export const reportEndOfCheck = (jobId: string, end: EndOfCheck): string | null => {
  switch (end.outcome) {
    case 'problem':
      return `The check ${jobId} failed (${end.problem})`
    case 'failed':
      return `The check ${jobId} could not be saved (${end.reason})`
    case 'job-lost':
      return `The check ${jobId} saved nothing, because it took too long or the person is gone`
    case 'checked':
    case 'not-allowed':
    case 'token-replaced':
    case 'interrupted':
      return null
  }
}

const LOST_STEPS = {
  'plan-checks': 'The checks could not be planned',
  'read-next-check': 'The next check could not be read',
  'remove-old-emails': 'The old emails could not be removed',
  'sign-of-life': 'The sign of life of the worker could not be saved',
}

export const reportLostDatabase = (step: keyof typeof LOST_STEPS, { reason }: Failure): string =>
  `${LOST_STEPS[step]} (${reason})`

const MINUTES_AFTER_BREAK = 1

export const PAUSE_AFTER_BREAK_IN_MILLISECONDS = MINUTES_AFTER_BREAK * MILLISECONDS_PER_MINUTE

export const reportBrokenChecks = (cause: string): string =>
  `The checks of the mailboxes broke and start again in ${countOf(MINUTES_AFTER_BREAK, 'minute')} (${cause})`

export type CheckingProgram = 'page' | 'worker'

export const chooseCheckingProgram = ({ isFolder }: { isFolder: boolean }): CheckingProgram =>
  isFolder ? 'page' : 'worker'

export const CHECKS_NEED_WORKER =
  'The emails are only checked while the worker runs. Start it in a second terminal with vp run worker'

export const WORKER_NEEDS_SERVER: Failure = {
  outcome: 'failed',
  reason:
    'The worker needs a Postgres server in DATABASE_URL. With a database in a folder, vp run start --mailbox gmail checks the emails itself',
}

export const WORKER_RUNS = 'The worker checks the emails of everybody who is signed in. Press Control and C to stop'
