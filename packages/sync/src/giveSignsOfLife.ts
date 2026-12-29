import type { Failure } from '@open-requests/core/commandResult'
import { PAUSE_BETWEEN_SIGNS_OF_LIFE_IN_MILLISECONDS } from '@open-requests/core/health'
import { reportLostDatabase } from '@open-requests/core/mailboxCheck'
import { nameCause } from '@open-requests/store/errorCause'
import type { Jobs } from '@open-requests/store/jobs'
import type { WorkerParts } from './runWorker.ts'

export type SignOfLifeParts = Pick<WorkerParts, 'readCurrentTime' | 'pause' | 'report' | 'signal'> & {
  jobs: Pick<Jobs, 'saveSignOfLife'>
}

const describeError = (error: unknown): Failure => ({ outcome: 'failed', reason: nameCause(error) })

export const giveSignsOfLife = async (parts: SignOfLifeParts): Promise<void> => {
  const { jobs, readCurrentTime, pause, report, signal } = parts
  while (!signal.aborted) {
    const saved = await jobs.saveSignOfLife(readCurrentTime().toISOString()).catch(describeError)
    if (saved.outcome === 'failed') report(reportLostDatabase('sign-of-life', saved))
    try {
      await pause(PAUSE_BETWEEN_SIGNS_OF_LIFE_IN_MILLISECONDS, signal)
    } catch (error) {
      if (!signal.aborted) throw error
    }
  }
}
