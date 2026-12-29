import { openStore } from '@open-requests/store/openStore'
import { runCommand } from './commandOutput.ts'
import { DRAFTS_FILE, importFiles } from './importFiles.ts'

await runCommand(async () => {
  const storage = await openStore(process.env, 'invented')
  if (storage.outcome === 'failed') return storage
  const { store } = storage
  const result = await importFiles({ draftsFile: DRAFTS_FILE, store, readNow: () => new Date() })
  await store.close()
  return result
})
