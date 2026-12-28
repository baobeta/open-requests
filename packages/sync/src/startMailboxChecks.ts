import { setTimeout as pause } from 'node:timers/promises'
import { checkMailbox, type CheckParts } from './checkMailbox.ts'
import { startChecks, type Checks, type ChecksParts } from './startChecks.ts'

export type MailboxChecksParts = Omit<CheckParts, 'jobs' | 'pause' | 'readCurrentTime' | 'signal' | 'longestCheck'> &
  Pick<ChecksParts, 'jobs' | 'longestPause' | 'report'> & { jobs: CheckParts['jobs'] }

const waitUntilStopped = (milliseconds: number, signal: AbortSignal): Promise<void> =>
  pause(milliseconds, undefined, { signal })

const readCurrentTime = (): Date => new Date()

export const startMailboxChecks = (parts: MailboxChecksParts): Checks =>
  startChecks({
    ...parts,
    readCurrentTime,
    pause: waitUntilStopped,
    chooseOffset: Math.random,
    check: (job, signal) => checkMailbox(job, { ...parts, readCurrentTime, pause: waitUntilStopped, signal }),
  })
