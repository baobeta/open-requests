import type { FastifyBaseLogger, FastifyInstance } from 'fastify'
import { chooseCheckingProgram, CHECKS_NEED_WORKER } from '@open-requests/core/mailboxCheck'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import type { GoogleSignIn } from '@open-requests/gmail/googleClient'
import type { Jobs } from '@open-requests/store/jobs'
import type { Database } from '@open-requests/store/openDatabase'
import type { People } from '@open-requests/store/people'
import type { MailboxChecksParts } from '@open-requests/sync/startMailboxChecks'
import { createReport } from '@open-requests/sync/programLog'
import { CHECKED_BY_ANOTHER_PROGRAM } from '@open-requests/sync/startChecks'
import { startMailboxChecks } from '@open-requests/sync/startMailboxChecks'
import { createPageServerWithSignIn, stopServer } from './pageServer.ts'

export type PageWithChecksParts = Pick<MailboxChecksParts, 'createReader' | 'longestPause'> & {
  pageDirectory: string
  settings: ServerSettings
  google: GoogleSignIn
  log: FastifyBaseLogger
  opened: { isFolder: boolean; readState: Database['readState']; people: People; jobs: Jobs }
}

export type PageWithChecks = {
  server: FastifyInstance
  startChecks: () => string | null
  stop: () => Promise<void>
}

export const openPageWithChecks = ({
  pageDirectory,
  settings,
  google,
  opened,
  createReader,
  longestPause,
  log,
}: PageWithChecksParts): PageWithChecks => {
  const { people, jobs, readState } = opened
  const checkingProgram = chooseCheckingProgram(opened)
  let checks = CHECKED_BY_ANOTHER_PROGRAM
  const server = createPageServerWithSignIn({
    pageDirectory,
    readCurrentTime: () => new Date(),
    readState,
    log,
    settings,
    google,
    people,
    jobs,
    checkingProgram,
    checks: { wake: () => checks.wake(), stopCheckOf: (personId) => checks.stopCheckOf(personId) },
  })
  return {
    server,
    startChecks: () => {
      if (checkingProgram === 'worker') return CHECKS_NEED_WORKER
      checks = startMailboxChecks({ people, jobs, settings, createReader, longestPause, report: createReport(log) })
      return null
    },
    stop: async () => {
      await Promise.all([stopServer(server), checks.stop()])
      await people.close()
    },
  }
}
