import type { Failure } from '@open-requests/core/commandResult'
import {
  chooseWorkerPause,
  findEarliestVisit,
  findLateSince,
  planFirstCheck,
  reportEndOfCheck,
  reportLostDatabase,
  type EndOfCheck,
} from '@open-requests/core/mailboxCheck'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import type { Jobs, TakenJob } from '@open-requests/store/jobs'
import type { Saved } from '@open-requests/store/store'

export type WorkerParts = {
  jobs: Pick<Jobs, 'planJob' | 'readPeopleWithoutJob' | 'takeDueJob'>
  settings: Pick<ServerSettings, 'checkEveryMinutes'>
  check: (job: TakenJob, signal: AbortSignal) => Promise<EndOfCheck>
  readCurrentTime: () => Date
  chooseOffset: () => number
  pause: (milliseconds: number, signal: AbortSignal) => Promise<unknown>
  longestPause: number
  report: (line: string) => void
  signal: AbortSignal
}

const CHECKS_AT_ONCE = 2
const PAUSE_WITHOUT_DATABASE_IN_MILLISECONDS = 60_000
const UNEXPECTED_PROBLEM: EndOfCheck = { outcome: 'problem', problem: 'unexpected' }

export const runWorker = async (parts: WorkerParts): Promise<void> => {
  const { jobs, settings, check, readCurrentTime, chooseOffset, pause, longestPause, report } = parts
  const breaking = new AbortController()
  const signal = AbortSignal.any([parts.signal, breaking.signal])

  const waitFor = async (milliseconds: number): Promise<void> => {
    try {
      await pause(milliseconds, signal)
    } catch (error) {
      if (!signal.aborted) throw error
    }
  }

  const planPeopleWithoutJob = async (): Promise<Saved | Failure> => {
    const now = readCurrentTime()
    const found = await jobs.readPeopleWithoutJob(findEarliestVisit(now))
    if (found.outcome === 'failed') return found
    for (const personId of found.personIds) {
      const dueAt = planFirstCheck(settings, chooseOffset(), now)
      const planned = await jobs.planJob(personId, { dueAt, isAskedByPerson: false })
      if (planned.outcome === 'failed') return planned
    }
    return { outcome: 'saved' }
  }

  const planFirstChecks = async (): Promise<void> => {
    while (!signal.aborted) {
      const planned = await planPeopleWithoutJob()
      if (planned.outcome === 'saved') return
      report(reportLostDatabase('plan-checks', planned))
      await waitFor(PAUSE_WITHOUT_DATABASE_IN_MILLISECONDS)
    }
  }

  const runCheck = async (job: TakenJob): Promise<void> => {
    const end = await check(job, signal).catch(() => UNEXPECTED_PROBLEM)
    const line = reportEndOfCheck(job.jobId, end)
    if (line !== null) report(line)
  }

  const takeJobs = async (): Promise<void> => {
    while (!signal.aborted) {
      const now = readCurrentTime()
      const next = await jobs.takeDueJob({ now: now.toISOString(), lateSince: findLateSince(settings, now) })
      switch (next.outcome) {
        case 'taken':
          await runCheck(next.job)
          break
        case 'nothing-due':
          await waitFor(chooseWorkerPause(next.nextDueAt, longestPause, now))
          break
        case 'failed':
          report(reportLostDatabase('read-next-check', next))
          await waitFor(PAUSE_WITHOUT_DATABASE_IN_MILLISECONDS)
      }
    }
  }

  const stopOthersAfterError = (error: unknown): never => {
    breaking.abort()
    throw error
  }
  const ends = await Promise.allSettled(
    [planFirstChecks(), ...Array.from({ length: CHECKS_AT_ONCE }, takeJobs)].map((part) =>
      part.catch(stopOthersAfterError),
    ),
  )
  const broken = ends.find((end) => end.status === 'rejected')
  if (broken) throw broken.reason
}
