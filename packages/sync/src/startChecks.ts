import { PAUSE_AFTER_BREAK_IN_MILLISECONDS, reportBrokenChecks } from '@open-requests/core/mailboxCheck'
import type { Jobs, TakenJob } from '@open-requests/store/jobs'
import { nameCause } from '@open-requests/store/errorCause'
import { runWorker, type WorkerParts } from './runWorker.ts'

export type ChecksParts = Omit<WorkerParts, 'signal' | 'jobs'> & { jobs: WorkerParts['jobs'] & Pick<Jobs, 'askForJob'> }

const PAUSE_BETWEEN_LOOKS_IN_MILLISECONDS = 3_000

export type Checks = {
  wake: () => void
  stopCheckOf: (personId: string) => void
  stop: () => Promise<void>
}

export const CHECKED_BY_ANOTHER_PROGRAM: Checks = {
  wake: () => {},
  stopCheckOf: () => {},
  stop: async () => {},
}

const createWakeablePause = (pause: WorkerParts['pause']) => {
  let alarm = new AbortController()
  let isWoken = false
  return {
    wake: (): void => {
      isWoken = true
      alarm.abort()
      alarm = new AbortController()
    },
    pause: async (milliseconds: number, signal: AbortSignal): Promise<void> => {
      if (isWoken) {
        isWoken = false
        return
      }
      const ownAlarm = alarm.signal
      try {
        await pause(milliseconds, AbortSignal.any([signal, ownAlarm]))
      } catch (error) {
        if (!signal.aborted && !ownAlarm.aborted) throw error
      }
    },
  }
}

export const startChecks = (parts: ChecksParts): Checks => {
  const stopping = new AbortController()
  const { signal } = stopping
  const { wake, pause } = createWakeablePause(parts.pause)
  const running = new Map<string, AbortController>()

  const waitUntilLost = async (job: TakenJob, signalOfCheck: AbortSignal): Promise<boolean> => {
    while (!signalOfCheck.aborted) {
      await parts.pause(PAUSE_BETWEEN_LOOKS_IN_MILLISECONDS, signalOfCheck)
      const asked = await parts.jobs.askForJob(job)
      if (asked.outcome === 'job-lost') return true
    }
    return false
  }

  const check: WorkerParts['check'] = async (job, signalOfWorker) => {
    const own = new AbortController()
    const ended = new AbortController()
    const watching = waitUntilLost(job, AbortSignal.any([signalOfWorker, own.signal, ended.signal])).then(
      (isLost) => isLost && own.abort(),
      () => {},
    )
    running.set(job.personId, own)
    try {
      return await parts.check(job, AbortSignal.any([signalOfWorker, own.signal]))
    } finally {
      ended.abort()
      await watching
      if (running.get(job.personId) === own) running.delete(job.personId)
    }
  }

  const keepRunning = async (): Promise<void> => {
    while (!signal.aborted) {
      try {
        await runWorker({ ...parts, check, pause, signal })
      } catch (error) {
        parts.report(reportBrokenChecks(nameCause(error)))
        await pause(PAUSE_AFTER_BREAK_IN_MILLISECONDS, signal)
      }
    }
  }

  const ended = keepRunning()
  return {
    wake,
    stopCheckOf: (personId) => running.get(personId)?.abort(),
    stop: () => {
      stopping.abort()
      return ended
    },
  }
}
