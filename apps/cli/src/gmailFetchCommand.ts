import { setTimeout as pause } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { runCommand } from './commandOutput.ts'
import { fetchGmail } from '@open-requests/gmail/gmailConnection'
import { createGmailReader } from '@open-requests/gmail/googleClient'
import { THREADS_FILE, TOKEN_FILE } from '@open-requests/files/mailFiles'

await runCommand(async () => {
  const { values } = parseArgs({
    options: { label: { type: 'string' }, query: { type: 'string' }, limit: { type: 'string' } },
  })
  return fetchGmail({
    environment: process.env,
    options: values,
    createReader: createGmailReader,
    tokenFile: TOKEN_FILE,
    threadsFile: THREADS_FILE,
    readNow: () => new Date(),
    pause,
    say: console.log,
  })
})
