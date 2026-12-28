import { describeStartFailure, PAGE_NOT_BUILT } from '@open-requests/core/localServer'
import { createProgramLog, createReport, endOnUnexpectedError } from '@open-requests/sync/programLog'
import { stopOnSignal } from '@open-requests/sync/stopOnSignal'
import { PAGE_DIRECTORY } from './pageFolder.ts'
import { isPageBuilt, startServer } from './pageServer.ts'
import { openTrial, TRIAL_PORT } from './signInTrial.ts'

const stop = async (message: string, close = async () => {}): Promise<never> => {
  console.error(message)
  await close()
  process.exit(1)
}

if (!(await isPageBuilt(PAGE_DIRECTORY))) await stop(PAGE_NOT_BUILT)
const log = createProgramLog()
endOnUnexpectedError(createReport(log))
const { server, address, newEmailsAddress, close } = await openTrial(PAGE_DIRECTORY, log)
const start = await startServer(server, TRIAL_PORT)
if (start.outcome === 'failed') await stop(describeStartFailure(start.reason, TRIAL_PORT, false), close)

stopOnSignal(close)
console.error('Nothing in this trial is real: the emails, the people and the Google are invented')
console.error(
  `Open ${address}\nTo let a new email arrive, open ${newEmailsAddress}. The page shows it within about 2 minutes\nPress Control and C to stop`,
)
