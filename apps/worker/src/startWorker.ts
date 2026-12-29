import { setTimeout as wait } from 'node:timers/promises'
import type { Jobs } from '@open-requests/store/jobs'
import type { People } from '@open-requests/store/people'
import { giveSignsOfLife } from '@open-requests/sync/giveSignsOfLife'
import { startMailboxChecks, type MailboxChecksParts } from '@open-requests/sync/startMailboxChecks'

export type WorkerProgramParts = MailboxChecksParts & {
  people: Pick<People, 'close'>
  jobs: Pick<Jobs, 'saveSignOfLife'>
}

export const startWorker = (parts: WorkerProgramParts): { stop: () => Promise<void> } => {
  const stopping = new AbortController()
  const signsOfLife = giveSignsOfLife({
    ...parts,
    readCurrentTime: () => new Date(),
    pause: (milliseconds, signal) => wait(milliseconds, undefined, { signal }),
    signal: stopping.signal,
  })
  const checks = startMailboxChecks(parts)
  return {
    stop: async () => {
      stopping.abort()
      await Promise.all([checks.stop(), signsOfLife])
      await parts.people.close()
    },
  }
}
