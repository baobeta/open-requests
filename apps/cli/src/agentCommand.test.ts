import { spawnSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vite-plus/test'

const NOBODY_LISTENS_HERE = 'http://127.0.0.1:9'
const NO_DATABASE = 'file:///nowhere/database'
const LONGEST_TEST_IN_MILLISECONDS = 30_000
const LONGEST_RUN_IN_MILLISECONDS = 20_000

let folderWithoutLogin: string
beforeAll(async () => {
  folderWithoutLogin = await mkdtemp(join(tmpdir(), 'open-requests-no-login-'))
})
afterAll(() => rm(folderWithoutLogin, { recursive: true }))

const runCommand = (file: string, options: string[]) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [`src/${file}`, ...options], {
    encoding: 'utf8',
    timeout: LONGEST_RUN_IN_MILLISECONDS,
    killSignal: 'SIGKILL',
    env: {
      ...process.env,
      ANTHROPIC_API_KEY: 'invented-key',
      ANTHROPIC_AUTH_TOKEN: '',
      ANTHROPIC_PROFILE: '',
      ANTHROPIC_CONFIG_DIR: folderWithoutLogin,
      ANTHROPIC_BASE_URL: NOBODY_LISTENS_HERE,
      DATABASE_URL: NO_DATABASE,
    },
  })
  return { status, output: `${stdout}${stderr}` }
}

test.each([
  ['agentCommand.ts', ['--model', 'haiku'], 'Unknown model: haiku'],
  ['agentCommand.ts', ['--limit', '0'], '--limit must be a whole number'],
  ['agentCommand.ts', ['--project', 'Solar X'], 'no open requests in "Solar X"'],
  ['agentCommand.ts', ['--request', 'x-1'], 'no open request "x-1"'],
  ['agentScoreCommand.ts', ['--model', 'haiku'], 'Unknown model: haiku'],
  ['agentScoreCommand.ts', ['--runs', 'many'], '--runs must be a whole number'],
  ['agentScoreCommand.ts', ['--set', 'other'], '--set must be one of: known, checked, unseen'],
])('%s stops before it asks Claude: %s', { timeout: LONGEST_TEST_IN_MILLISECONDS }, (file, options, message) => {
  const { status, output } = runCommand(file, options)
  expect(status).toBe(1)
  expect(output).toContain(message)
  expect(output).not.toContain('ECONNREFUSED')
})
