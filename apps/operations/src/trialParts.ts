import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildSettingsOfTrial, PROJECT_OF_THE_TRIAL } from '@open-requests/core/trial'
import { runDocker } from './docker.ts'
import { REPOSITORY } from './folders.ts'
import type { Finished, RunOptions } from './runProgram.ts'

export const FOLDER_OF_SECRETS = join(tmpdir(), `${PROJECT_OF_THE_TRIAL}-secrets`)

const COMPOSE_FILES = ['compose.yaml', 'compose.trial.yaml'].flatMap((name) => [
  '--file',
  join(REPOSITORY, 'deploy', name),
])

export const composeTrial = (options: string[], wishes: Omit<RunOptions, 'environment'> = {}): Promise<Finished> =>
  runDocker(['compose', '--project-name', PROJECT_OF_THE_TRIAL, ...COMPOSE_FILES, ...options], {
    ...wishes,
    added: buildSettingsOfTrial(FOLDER_OF_SECRETS),
  })

const ASK_WHETHER_READY =
  "fetch('http://127.0.0.1:4310/readyz').then(({ ok }) => process.exit(ok ? 0 : 1), () => process.exit(1))"

export const isTrialReady = async (): Promise<boolean> =>
  (await composeTrial(['exec', '--no-TTY', 'server', 'node', '--eval', ASK_WHETHER_READY])).exitCode === 0
