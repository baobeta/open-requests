import { setTimeout as pause } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { runCommand } from './commandOutput.ts'
import { fetchGmail } from '@open-requests/gmail/gmailConnection'
import { createGmailReader } from '@open-requests/gmail/googleClient'
import { LAST_FETCH_FILE, TOKEN_FILE } from '@open-requests/files/mailFiles'
import { openStore } from '@open-requests/store/openStore'

await runCommand(async () => {
  const { values } = parseArgs({
    options: { label: { type: 'string' }, query: { type: 'string' }, limit: { type: 'string' } },
  })
  const storage = openStore(process.env, 'fetched')
  if (storage.outcome === 'failed') return storage
  const { store } = storage
  const result = await fetchGmail({
    environment: process.env,
    options: values,
    createReader: createGmailReader,
    tokenFile: TOKEN_FILE,
    store,
    lastFetchFile: LAST_FETCH_FILE,
    readNow: () => new Date(),
    pause,
    say: console.log,
  })
  await store.close()
  return result
})
