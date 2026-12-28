import type { Failure } from './commandResult.ts'
import { findOldDatabase, type MigrationState } from './migrations.ts'

export const HEALTH_PATH = '/healthz'
export const READY_PATH = '/readyz'
export const PATHS_OF_HEALTH = [HEALTH_PATH, READY_PATH]
export const RUNNING = { isRunning: true }

const MILLISECONDS_PER_SECOND = 1000

export type NextDue = { outcome: 'read'; nextDueAt: string | null }

export type ReadyAnswer =
  | { isReady: true; oldestDueCheckInSeconds: number | null }
  | { isReady: false; problem: 'database' | 'migrations' }

export type Readiness = { cause: string | null; answer: ReadyAnswer }

const measureWait = (nextDueAt: string | null, now: Date): number | null => {
  if (nextDueAt === null) return null
  const wait = now.getTime() - Date.parse(nextDueAt)
  return wait < 0 ? null : Math.floor(wait / MILLISECONDS_PER_SECOND)
}

const refuseReady = (problem: 'database' | 'migrations', { reason }: Failure): Readiness => ({
  cause: reason,
  answer: { isReady: false, problem },
})

export const decideReadiness = (state: MigrationState | Failure, nextDue: NextDue | Failure, now: Date): Readiness => {
  if (state.outcome === 'failed') return refuseReady('database', state)
  const oldDatabase = findOldDatabase(state)
  if (oldDatabase !== null) return refuseReady('migrations', oldDatabase)
  if (nextDue.outcome === 'failed') return refuseReady('database', nextDue)
  return {
    cause: null,
    answer: { isReady: true, oldestDueCheckInSeconds: measureWait(nextDue.nextDueAt, now) },
  }
}
