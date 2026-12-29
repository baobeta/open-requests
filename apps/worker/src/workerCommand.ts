import { chooseGoogle, USES_INVENTED_GOOGLE } from '@open-requests/core/inventedGoogle'
import { WORKER_RUNS } from '@open-requests/core/mailboxCheck'
import { refuseOtherDatabase } from '@open-requests/core/migrations'
import { readWorkerSettings } from '@open-requests/core/serverSettings'
import { createGmailReader } from '@open-requests/gmail/googleClient'
import { openPeople } from '@open-requests/store/openStore'
import { readSecretFiles } from '@open-requests/store/readSecretFiles'
import { createProgramLog, createReport, endOnUnexpectedError } from '@open-requests/sync/programLog'
import { stopOnSignal } from '@open-requests/sync/stopOnSignal'
import { startWorker } from './startWorker.ts'

const LONGEST_PAUSE_IN_MILLISECONDS = 2_000

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const report = createReport(createProgramLog())
endOnUnexpectedError(report)

const read = readWorkerSettings(process.env, await readSecretFiles(process.env))
if (read.outcome === 'failed') stop(read.reason)
const opened = await openPeople(process.env)
if (opened.outcome === 'failed') stop(opened.reason)
const otherDatabase = refuseOtherDatabase(await opened.readState())
if (otherDatabase !== null) stop(otherDatabase.reason)

const { settings } = read
const { people, jobs } = opened
const worker = startWorker({
  people,
  jobs,
  settings,
  createReader: (refreshToken) =>
    createGmailReader(settings.client, refreshToken, chooseGoogle(settings.inventedGoogle)),
  longestPause: LONGEST_PAUSE_IN_MILLISECONDS,
  report,
})
stopOnSignal(worker.stop)
console.error(WORKER_RUNS)
if (settings.inventedGoogle !== null) console.error(USES_INVENTED_GOOGLE)
