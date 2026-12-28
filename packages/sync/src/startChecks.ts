import { PAUSE_AFTER_BREAK_IN_MILLISECONDS, reportBrokenChecks } from '@open-requests/core/mailboxCheck'
import { nameCause } from '@open-requests/store/errorCause'
import { runWorker, type WorkerParts } from './runWorker.ts'

export type ChecksParts = Omit<WorkerParts, 'signal'>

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

  const check: WorkerParts['check'] = async (job, signalOfWorker) => {
    const own = new AbortController()
    running.set(job.personId, own)
    try {
      return await parts.check(job, AbortSignal.any([signalOfWorker, own.signal]))
    } finally {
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
