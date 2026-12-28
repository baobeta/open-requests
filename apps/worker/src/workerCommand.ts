import { DEFAULT_PORT } from '@open-requests/core/localServer'
import { WORKER_NEEDS_SERVER, WORKER_RUNS } from '@open-requests/core/mailboxCheck'
import { readServerSettings } from '@open-requests/core/serverSettings'
import { createGmailReader } from '@open-requests/gmail/googleClient'
import { openPeople } from '@open-requests/store/openStore'
import { startMailboxChecks } from '@open-requests/sync/startMailboxChecks'

const LONGEST_PAUSE_IN_MILLISECONDS = 2_000

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const read = readServerSettings(process.env, DEFAULT_PORT)
if (read.outcome === 'failed') stop(read.reason)
const opened = openPeople(process.env)
if (opened.outcome === 'failed') stop(opened.reason)
if (opened.isFolder) stop(WORKER_NEEDS_SERVER)

const { settings } = read
const { people, jobs } = opened
const checks = startMailboxChecks({
  people,
  jobs,
  settings,
  createReader: (refreshToken) => createGmailReader(settings.client, refreshToken),
  longestPause: LONGEST_PAUSE_IN_MILLISECONDS,
  report: console.error,
})
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await checks.stop()
    await people.close()
    process.exit(0)
  })
}
console.log(WORKER_RUNS)
