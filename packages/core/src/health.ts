import type { Failure } from './commandResult.ts'
import { refuseOtherDatabase, type MigrationState } from './migrations.ts'
import { countOf } from './wording.ts'

export const HEALTH_PATH = '/healthz'
export const READY_PATH = '/readyz'
export const PATHS_OF_HEALTH = [HEALTH_PATH, READY_PATH]
export const RUNNING = { isRunning: true }

export const PAUSE_BETWEEN_SIGNS_OF_LIFE_IN_MILLISECONDS = 30_000

const LONGEST_SILENCE_OF_WORKER_IN_SECONDS = 120
const MOST_SECONDS_THAT_CLOCKS_DIFFER = 120
const PAUSES_THAT_A_CHECK_CAN_WAIT = 3
const SECONDS_PER_MINUTE = 60
const MILLISECONDS_PER_SECOND = 1000

export type NextDue = { outcome: 'read'; nextDueAt: string | null }

export type SignOfLife = { outcome: 'read'; aliveAt: string | null }

export type ChecksOfMailboxes = {
  checkEveryMinutes: number
  nextDue: NextDue | Failure
  signOfLife: SignOfLife | Failure | null
}

export type ReadyAnswer =
  | { isReady: true; oldestDueCheckInSeconds: number | null }
  | { isReady: false; problem: 'database' | 'migrations' | 'worker' }
  | { isReady: false; problem: 'late-checks'; oldestDueCheckInSeconds: number }

export type Readiness = { cause: string | null; answer: ReadyAnswer }

const measureSecondsSince = (time: string, now: Date): number =>
  Math.floor((now.getTime() - Date.parse(time)) / MILLISECONDS_PER_SECOND)

const measureWait = (nextDueAt: string | null, now: Date): number | null => {
  if (nextDueAt === null) return null
  const wait = measureSecondsSince(nextDueAt, now)
  return wait < 0 ? null : wait
}

const refuseReady = (problem: 'database' | 'migrations' | 'worker', cause: string): Readiness => ({
  cause,
  answer: { isReady: false, problem },
})

const findSilenceOfWorker = ({ aliveAt }: SignOfLife, now: Date): string | null => {
  if (aliveAt === null) return 'The worker never gave a sign of life'
  const silence = measureSecondsSince(aliveAt, now)
  if (silence < -MOST_SECONDS_THAT_CLOCKS_DIFFER)
    return `The last sign of life of the worker is ${countOf(-silence, 'second')} in the future. Compare the clocks of the page and the worker`
  return silence > LONGEST_SILENCE_OF_WORKER_IN_SECONDS
    ? `The worker gave its last sign of life ${countOf(silence, 'second')} ago`
    : null
}

const decideAboutLateChecks = (
  { nextDueAt }: NextDue,
  { checkEveryMinutes }: Pick<ChecksOfMailboxes, 'checkEveryMinutes'>,
  now: Date,
): Readiness => {
  const oldestDueCheckInSeconds = measureWait(nextDueAt, now)
  const longestNormalWait = PAUSES_THAT_A_CHECK_CAN_WAIT * checkEveryMinutes * SECONDS_PER_MINUTE
  if (oldestDueCheckInSeconds === null || oldestDueCheckInSeconds <= longestNormalWait)
    return { cause: null, answer: { isReady: true, oldestDueCheckInSeconds } }
  return {
    cause: `The oldest check of a mailbox has waited for ${countOf(oldestDueCheckInSeconds, 'second')}, and at most ${longestNormalWait} are normal`,
    answer: { isReady: false, problem: 'late-checks', oldestDueCheckInSeconds },
  }
}

export const decideReadiness = (
  state: MigrationState | Failure,
  { nextDue, signOfLife, checkEveryMinutes }: ChecksOfMailboxes,
  now: Date,
): Readiness => {
  if (state.outcome === 'failed') return refuseReady('database', state.reason)
  const otherDatabase = refuseOtherDatabase(state)
  if (otherDatabase !== null) return refuseReady('migrations', otherDatabase.reason)
  if (nextDue.outcome === 'failed') return refuseReady('database', nextDue.reason)
  if (signOfLife?.outcome === 'failed') return refuseReady('database', signOfLife.reason)
  const silence = signOfLife === null ? null : findSilenceOfWorker(signOfLife, now)
  return silence === null ? decideAboutLateChecks(nextDue, { checkEveryMinutes }, now) : refuseReady('worker', silence)
}
