import { fillInSecrets } from '@open-requests/core/secretFiles'
import { readPlaceOfInventedGoogle } from '@open-requests/core/inventedGoogle'
import { readSecretFiles } from '@open-requests/store/readSecretFiles'
import { stopOnSignal } from '@open-requests/sync/stopOnSignal'
import { startTrialGoogle } from './trialGoogle.ts'

const { environment } = fillInSecrets(process.env, await readSecretFiles(process.env, ['GOOGLE_CLIENT_SECRET']), [
  'GOOGLE_CLIENT_SECRET',
])
const read = readPlaceOfInventedGoogle(environment)
if (read.outcome === 'failed') {
  console.error(read.reason)
  process.exit(1)
}
const google = await startTrialGoogle(read.client, read.place)
stopOnSignal(google.close)
console.error(`This Google is invented. To let a new email arrive, open ${google.arrivalsAddress}`)
