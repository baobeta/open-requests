import { randomBytes } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { buildSecretsOfTrial, TRIAL_DID_NOT_START, TRIAL_IS_READY, TRIAL_RUNS_ALREADY } from '@open-requests/core/trial'
import { waitUntil } from './docker.ts'
import { runCommand } from './runCommand.ts'
import { composeTrial, FOLDER_OF_SECRETS, isTrialReady } from './trialParts.ts'

const ONLY_OWNER_MAY_OPEN = 0o700
const READABLE_IN_THE_CONTAINER = 0o444
const LENGTH_OF_SECRET_IN_BYTES = 24
const LENGTH_OF_KEY_IN_BYTES = 32
const LONGEST_START_IN_MILLISECONDS = 60_000

const makeFolderOfSecrets = async (): Promise<boolean> => {
  try {
    await mkdir(FOLDER_OF_SECRETS, { mode: ONLY_OWNER_MAY_OPEN })
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false
    throw error
  }
}

const writeSecrets = async (): Promise<void> => {
  const secrets = buildSecretsOfTrial({
    databasePassword: randomBytes(LENGTH_OF_SECRET_IN_BYTES).toString('hex'),
    programPassword: randomBytes(LENGTH_OF_SECRET_IN_BYTES).toString('hex'),
    clientSecret: randomBytes(LENGTH_OF_SECRET_IN_BYTES).toString('hex'),
    tokenKey: randomBytes(LENGTH_OF_KEY_IN_BYTES).toString('base64'),
  })
  for (const [name, text] of Object.entries(secrets))
    await writeFile(join(FOLDER_OF_SECRETS, name), text, { flag: 'wx', mode: READABLE_IN_THE_CONTAINER })
}

await runCommand({
  run: async (signal) => {
    if (!(await makeFolderOfSecrets())) throw new Error(TRIAL_RUNS_ALREADY)
    await writeSecrets()
    const started = await composeTrial(['up', '--build', '--detach', '--wait'], { shows: 'everything', signal })
    if (started.exitCode !== 0) throw new Error(TRIAL_DID_NOT_START)
    await waitUntil(isTrialReady, {
      longestWait: LONGEST_START_IN_MILLISECONDS,
      problem: TRIAL_DID_NOT_START,
      signal,
    })
    console.log(TRIAL_IS_READY)
    return 0
  },
})
