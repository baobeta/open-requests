import { WORKER_RUNS } from '@open-requests/core/mailboxCheck'
import { findOldDatabase } from '@open-requests/core/migrations'
import { readWorkerSettings } from '@open-requests/core/serverSettings'
import { createGmailReader } from '@open-requests/gmail/googleClient'
import { openPeople } from '@open-requests/store/openStore'
import { createProgramLog, createReport, endOnUnexpectedError } from '@open-requests/sync/programLog'
import { stopOnSignal } from '@open-requests/sync/stopOnSignal'
import { readTokenKeyFile } from '@open-requests/sync/tokenKeyFile'
import { startWorker } from './startWorker.ts'

const LONGEST_PAUSE_IN_MILLISECONDS = 2_000

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const report = createReport(createProgramLog())
endOnUnexpectedError(report)

const read = readWorkerSettings(process.env, { tokenKeyFile: await readTokenKeyFile(process.env) })
if (read.outcome === 'failed') stop(read.reason)
const opened = openPeople(process.env)
if (opened.outcome === 'failed') stop(opened.reason)
const oldDatabase = findOldDatabase(await opened.readState())
if (oldDatabase !== null) stop(oldDatabase.reason)

const { settings } = read
const { people, jobs } = opened
const worker = startWorker({
  people,
  jobs,
  settings,
  createReader: (refreshToken) => createGmailReader(settings.client, refreshToken),
  longestPause: LONGEST_PAUSE_IN_MILLISECONDS,
  report,
})
stopOnSignal(worker.stop)
console.error(WORKER_RUNS)
