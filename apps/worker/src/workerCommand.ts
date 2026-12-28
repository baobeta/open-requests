import { DEFAULT_PORT } from '@open-requests/core/localServer'
import { chooseCheckingProgram, WORKER_NEEDS_SERVER, WORKER_RUNS } from '@open-requests/core/mailboxCheck'
import { readServerSettings } from '@open-requests/core/serverSettings'
import { createGmailReader } from '@open-requests/gmail/googleClient'
import { openPeople } from '@open-requests/store/openStore'
import { stopOnSignal } from '@open-requests/sync/stopOnSignal'
import { startWorker } from './startWorker.ts'

const LONGEST_PAUSE_IN_MILLISECONDS = 2_000

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const read = readServerSettings(process.env, DEFAULT_PORT)
if (read.outcome === 'failed') stop(read.reason)
const opened = openPeople(process.env)
if (opened.outcome === 'failed') stop(opened.reason)
if (chooseCheckingProgram(opened) === 'page') stop(WORKER_NEEDS_SERVER)

const { settings } = read
const { people, jobs } = opened
const worker = startWorker({
  people,
  jobs,
  settings,
  createReader: (refreshToken) => createGmailReader(settings.client, refreshToken),
  longestPause: LONGEST_PAUSE_IN_MILLISECONDS,
  report: console.error,
})
stopOnSignal(worker.stop)
console.log(WORKER_RUNS)
