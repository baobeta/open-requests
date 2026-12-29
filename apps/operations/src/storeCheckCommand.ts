import { randomUUID } from 'node:crypto'
import { removeContainer } from './docker.ts'
import { STORE_PACKAGE } from './folders.ts'
import { runCommand } from './runCommand.ts'
import { runProgram } from './runProgram.ts'
import { startTemporaryPostgres } from './temporaryPostgres.ts'

const CONTAINER = `open-requests-store-check-${randomUUID()}`

await runCommand({
  run: async (signal) => {
    const { address } = await startTemporaryPostgres(CONTAINER, signal)
    const tests = await runProgram('vp', ['test', 'run', '--config', 'storeCheck.config.ts'], {
      environment: { ...process.env, DATABASE_URL: address },
      folder: STORE_PACKAGE,
      shows: 'everything',
      signal,
    })
    return tests.exitCode
  },
  cleanUp: () => removeContainer(CONTAINER),
})
