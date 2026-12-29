import { reportTracesLeft } from '@open-requests/core/accountMessages'
import type { Failure } from '@open-requests/core/commandResult'
import { reportLostDatabase } from '@open-requests/core/mailboxCheck'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { nameCause } from '@open-requests/store/errorCause'
import type { People } from '@open-requests/store/people'
import type { WorkerParts } from './runWorker.ts'

export type RemovalParts = Pick<WorkerParts, 'readCurrentTime' | 'pause' | 'report' | 'signal'> & {
  people: Pick<People, 'removeOldThreads' | 'removeTraces'>
  settings: Pick<ServerSettings, 'keepEmailsDays'>
}

const PAUSE_BETWEEN_REMOVALS_IN_MILLISECONDS = 24 * 60 * 60_000
const PAUSE_AFTER_FAILURE_IN_MILLISECONDS = 60_000

const describeError = (error: unknown): Failure => ({ outcome: 'failed', reason: nameCause(error) })

export const keepRemovingOldEmails = async (parts: RemovalParts): Promise<void> => {
  const { people, settings, readCurrentTime, pause, report, signal } = parts
  const { keepEmailsDays } = settings

  const removeOnce = async (): Promise<number> => {
    const removed = await people.removeOldThreads({ keepEmailsDays, now: readCurrentTime() }).catch(describeError)
    if (removed.outcome === 'failed') {
      report(reportLostDatabase('remove-old-emails', removed))
      return PAUSE_AFTER_FAILURE_IN_MILLISECONDS
    }
    if (removed.count > 0) {
      const cleaned = await people.removeTraces().catch(describeError)
      if (cleaned.outcome === 'failed') report(reportTracesLeft(cleaned.reason))
    }
    return PAUSE_BETWEEN_REMOVALS_IN_MILLISECONDS
  }

  while (!signal.aborted) {
    const nextPause = await removeOnce()
    try {
      await pause(nextPause, signal)
    } catch (error) {
      if (!signal.aborted) throw error
    }
  }
}
