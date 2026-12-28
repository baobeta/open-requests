import { DRAFTS_FILE, LAST_FETCH_FILE, THREADS_FILE } from '@open-requests/files/mailFiles'
import { openStore } from '@open-requests/store/openStore'
import { runCommand } from './commandOutput.ts'
import { importFiles } from './importFiles.ts'

await runCommand(async () => {
  const invented = openStore(process.env, 'invented')
  if (invented.outcome === 'failed') return invented
  const fetched = openStore(process.env, 'fetched')
  if (fetched.outcome === 'failed') return fetched
  const result = await importFiles({
    draftsFile: DRAFTS_FILE,
    threadsFile: THREADS_FILE,
    lastFetchFile: LAST_FETCH_FILE,
    inventedStore: invented.store,
    fetchedStore: fetched.store,
    readNow: () => new Date(),
  })
  await Promise.all([invented.store.close(), fetched.store.close()])
  return result
})
