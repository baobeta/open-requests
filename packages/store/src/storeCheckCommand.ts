import { spawn, type StdioOptions } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'

const IMAGE = 'postgres:17-alpine'
const CONTAINER = `open-requests-store-check-${randomUUID()}`
const FREE_PORT_OF_THIS_COMPUTER = '127.0.0.1::5432'
const PASSWORD_LENGTH_IN_BYTES = 24
const LONGEST_START_IN_MILLISECONDS = 60_000
const PAUSE_BETWEEN_TRIES_IN_MILLISECONDS = 200
const SIGNALS_TO_STOP = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const

type Finished = { exitCode: number; output: string }
type RunOptions = { environment?: Record<string, string>; output?: 'keep' | 'show'; signal?: AbortSignal }

const run = (command: string, options: string[], { environment = {}, output = 'keep', signal }: RunOptions = {}) =>
  new Promise<Finished>((resolve, reject) => {
    const isShown = output === 'show'
    const stdio: StdioOptions = ['ignore', isShown ? 'inherit' : 'pipe', 'inherit']
    const program = spawn(command, options, {
      env: { ...process.env, ...environment },
      stdio,
      detached: !isShown,
      ...(signal ? { signal } : {}),
    })
    let text = ''
    program.stdout?.on('data', (part: Buffer) => (text += part.toString()))
    program.on('error', reject)
    program.on('close', (exitCode) => resolve({ exitCode: exitCode ?? 1, output: text.trim() }))
  })

const askDocker = async (options: string[], environment: Record<string, string> = {}): Promise<string> => {
  const { exitCode, output } = await run('docker', options, { environment })
  if (exitCode !== 0) throw new Error(`docker ${options[0]} ended with ${exitCode}`)
  return output
}

const isServerReady = async (): Promise<boolean> => {
  const { exitCode } = await run('docker', ['exec', CONTAINER, 'pg_isready', '--quiet', '--host', '127.0.0.1'])
  return exitCode === 0
}

const waitForServer = async (signal: AbortSignal): Promise<void> => {
  const lastTryAt = performance.now() + LONGEST_START_IN_MILLISECONDS
  while (!(await isServerReady())) {
    if (performance.now() > lastTryAt) throw new Error('Postgres did not start in time')
    await wait(PAUSE_BETWEEN_TRIES_IN_MILLISECONDS, undefined, { signal })
  }
}

const testStoreInContainer = async (signal: AbortSignal): Promise<number> => {
  const password = randomBytes(PASSWORD_LENGTH_IN_BYTES).toString('hex')
  await askDocker(
    [
      'run',
      '--detach',
      '--name',
      CONTAINER,
      '--publish',
      FREE_PORT_OF_THIS_COMPUTER,
      '--env',
      'POSTGRES_PASSWORD',
      IMAGE,
    ],
    { POSTGRES_PASSWORD: password },
  )
  signal.throwIfAborted()
  await waitForServer(signal)
  const address = await askDocker(['port', CONTAINER, '5432/tcp'])
  const tests = await run('vp', ['test', 'run', '--config', 'storeCheck.config.ts'], {
    environment: { DATABASE_URL: `postgres://postgres:${password}@${address}/postgres` },
    output: 'show',
    signal,
  })
  return tests.exitCode
}

const removeContainer = async (): Promise<void> => {
  try {
    await askDocker(['rm', '--force', '--volumes', CONTAINER])
  } catch {
    console.error(`The container could not be removed. If it exists, remove it with: docker rm --force ${CONTAINER}`)
    process.exitCode = 1
  }
}

const interruption = new AbortController()
const { signal } = interruption
for (const name of SIGNALS_TO_STOP) process.on(name, () => interruption.abort(new Error(`Stopped by ${name}`)))

const describeProblem = (error: unknown): string => (error instanceof Error ? error.message : String(error))

try {
  process.exitCode = await testStoreInContainer(signal)
} catch (error) {
  console.error(describeProblem(signal.aborted ? signal.reason : error))
  process.exitCode = 1
} finally {
  await removeContainer()
}
