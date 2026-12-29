import { setTimeout as wait } from 'node:timers/promises'
import { chooseEnvironmentOfDocker } from '@open-requests/core/dockerEnvironment'
import { runProgram, type Finished, type RunOptions } from './runProgram.ts'

const PAUSE_BETWEEN_TRIES_IN_MILLISECONDS = 200

type DockerOptions = Omit<RunOptions, 'environment'> & { added?: Record<string, string> }

export const runDocker = (options: string[], { added = {}, ...others }: DockerOptions = {}): Promise<Finished> =>
  runProgram('docker', options, { ...others, environment: chooseEnvironmentOfDocker(process.env, added) })

export const askDocker = async (options: string[], wishes: DockerOptions = {}): Promise<string> => {
  const { exitCode, output, complaints } = await runDocker(options, wishes)
  if (exitCode !== 0) throw new Error(`docker ${options[0]} ended with ${exitCode}\n${complaints}`.trim())
  return output
}

export const waitUntil = async (
  isReady: () => Promise<boolean>,
  { longestWait, problem, signal }: { longestWait: number; problem: string; signal?: AbortSignal },
): Promise<void> => {
  const lastTryAt = performance.now() + longestWait
  while (!(await isReady())) {
    if (performance.now() > lastTryAt) throw new Error(problem)
    await wait(PAUSE_BETWEEN_TRIES_IN_MILLISECONDS, undefined, signal ? { signal } : {})
  }
}

export const removeContainer = async (container: string): Promise<boolean> => {
  const { exitCode } = await runDocker(['rm', '--force', '--volumes', container])
  if (exitCode !== 0)
    console.error(`The container could not be removed. If it exists, remove it with: docker rm --force ${container}`)
  return exitCode === 0
}
