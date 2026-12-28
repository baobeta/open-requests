import type { People } from '@open-requests/store/people'
import { startMailboxChecks, type MailboxChecksParts } from '@open-requests/sync/startMailboxChecks'

export type WorkerProgramParts = MailboxChecksParts & { people: Pick<People, 'close'> }

export const startWorker = (parts: WorkerProgramParts): { stop: () => Promise<void> } => {
  const checks = startMailboxChecks(parts)
  return {
    stop: async () => {
      await checks.stop()
      await parts.people.close()
    },
  }
}
