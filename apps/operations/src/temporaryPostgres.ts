import { randomBytes } from 'node:crypto'
import { askDocker, runDocker, waitUntil } from './docker.ts'

export const POSTGRES_IMAGE = 'postgres:17.12-bookworm'

const FREE_PORT_OF_THIS_COMPUTER = '127.0.0.1::5432'
const PASSWORD_LENGTH_IN_BYTES = 24
const LONGEST_START_IN_MILLISECONDS = 60_000

const runPostgres = async (container: string, network: string[], signal: AbortSignal): Promise<string> => {
  const password = randomBytes(PASSWORD_LENGTH_IN_BYTES).toString('hex')
  await askDocker(['run', '--detach', '--name', container, ...network, '--env', 'POSTGRES_PASSWORD', POSTGRES_IMAGE], {
    added: { POSTGRES_PASSWORD: password },
  })
  signal.throwIfAborted()
  await waitUntil(
    async () => (await runDocker(['exec', container, 'pg_isready', '--quiet', '--host', '127.0.0.1'])).exitCode === 0,
    { longestWait: LONGEST_START_IN_MILLISECONDS, problem: 'Postgres did not start in time', signal },
  )
  return password
}

export const startLonelyPostgres = async (container: string, signal: AbortSignal): Promise<void> => {
  await runPostgres(container, ['--network', 'none'], signal)
}

export const startTemporaryPostgres = async (container: string, signal: AbortSignal): Promise<{ address: string }> => {
  const password = await runPostgres(container, ['--publish', FREE_PORT_OF_THIS_COMPUTER], signal)
  const port = await askDocker(['port', container, '5432/tcp'])
  return { address: `postgres://postgres:${password}@${port}/postgres` }
}
