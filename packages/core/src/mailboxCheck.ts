import { buildLabelQuery } from './gmailFetch.ts'
import type { KindOfProblem } from './googleProblem.ts'
import type { FetchOfPerson, GmailConnection } from './people.ts'
import type { ServerSettings } from './serverSettings.ts'
import { decideSignIn } from './signIn.ts'

export type ProblemOfCheck = KindOfProblem | 'unknown-answer' | 'too-slow' | 'not-saved' | 'unexpected'

export type CheckPlan = { outcome: 'planned'; dueAt: string } | { outcome: 'not-planned' }

export type PlanAfterProblem = { tries: number; dueAt: string | null }

export type KindOfFetch = 'full' | 'changes'

type IntervalSetting = Pick<ServerSettings, 'checkEveryMinutes'>

type CheckedPerson = { address: string; lastOpenedAt: string } & Pick<GmailConnection, 'needsSignIn'>

type KnownMailbox = {
  lastFetch: Pick<FetchOfPerson, 'query' | 'threadIds'> | null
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
const MILLISECONDS_PER_MINUTE = 60_000
const MILLISECONDS_PER_DAY = 24 * 60 * MILLISECONDS_PER_MINUTE

const NOT_PLANNED: CheckPlan = { outcome: 'not-planned' }

const addMinutes = (now: Date, minutes: number): string =>
  new Date(now.getTime() + minutes * MILLISECONDS_PER_MINUTE).toISOString()

export const lockJob = (now: Date): string => addMinutes(now, LOCK_OF_A_JOB_IN_MINUTES)

const planIn = (minutes: number, now: Date): CheckPlan => ({ outcome: 'planned', dueAt: addMinutes(now, minutes) })

const readDueTime = (plan: CheckPlan): string | null => (plan.outcome === 'planned' ? plan.dueAt : null)

const canPass = (problem: ProblemOfCheck): boolean => !PROBLEMS_THAT_ONLY_A_PERSON_CAN_SOLVE.includes(problem)

export const findEarliestVisit = (now: Date): string =>
  new Date(now.getTime() - DAYS_OF_CHECKS_AFTER_A_VISIT * MILLISECONDS_PER_DAY).toISOString()

const comesToThePage = (lastOpenedAt: string, now: Date): boolean =>
  Date.parse(lastOpenedAt) > Date.parse(findEarliestVisit(now))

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

const isRecentFullFetch = (fullFetchAt: string, now: Date): boolean => {
  const age = now.getTime() - Date.parse(fullFetchAt)
  return age >= 0 && age < DAYS_BETWEEN_FULL_FETCHES * MILLISECONDS_PER_DAY
}

export const chooseKindOfFetch = (
  { lastFetch, historyId, fullFetchAt, storedIds }: KnownMailbox,
  { label }: Pick<ServerSettings, 'label'>,
  now: Date,
): KindOfFetch => {
  if (lastFetch === null || historyId === null || fullFetchAt === null) return 'full'
  const isSameQuestion = lastFetch.query === buildLabelQuery(label)
  const hasEveryThread = lastFetch.threadIds.every((id) => storedIds.includes(id))
  return isSameQuestion && hasEveryThread && isRecentFullFetch(fullFetchAt, now) ? 'changes' : 'full'
}

export const chooseWorkerPause = (nextDueAt: string | null, longestPause: number, now: Date): number => {
  const untilNextCheck = nextDueAt === null ? longestPause : Date.parse(nextDueAt) - now.getTime()
  return Math.max(SHORTEST_PAUSE_OF_WORKER_IN_MILLISECONDS, Math.min(longestPause, untilNextCheck))
}
