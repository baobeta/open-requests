import { setTimeout as pause } from 'node:timers/promises'
import { checkMailbox, type CheckParts } from './checkMailbox.ts'
import { keepRemovingOldEmails, type RemovalParts } from './removeOldEmails.ts'
import { startChecks, type Checks, type ChecksParts } from './startChecks.ts'

export type MailboxChecksParts = Omit<CheckParts, 'jobs' | 'pause' | 'readCurrentTime' | 'signal' | 'longestCheck'> &
  Pick<ChecksParts, 'jobs' | 'longestPause' | 'report'> & {
    jobs: CheckParts['jobs']
    people: RemovalParts['people']
    settings: RemovalParts['settings']
  }

const waitUntilStopped = (milliseconds: number, signal: AbortSignal): Promise<void> =>
  pause(milliseconds, undefined, { signal })

const readCurrentTime = (): Date => new Date()

export const startMailboxChecks = (parts: MailboxChecksParts): Checks => {
  const stopping = new AbortController()
  const checks = startChecks({
    ...parts,
    readCurrentTime,
    pause: waitUntilStopped,
    chooseOffset: Math.random,
    check: (job, signal) => checkMailbox(job, { ...parts, readCurrentTime, pause: waitUntilStopped, signal }),
  })
  const removal = keepRemovingOldEmails({ ...parts, readCurrentTime, pause: waitUntilStopped, signal: stopping.signal })
  return {
    ...checks,
    stop: async () => {
      stopping.abort()
      await Promise.all([checks.stop(), removal])
    },
  }
}
