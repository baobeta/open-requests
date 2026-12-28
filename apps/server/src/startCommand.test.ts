import { spawnSync } from 'node:child_process'
import { expect, test } from 'vite-plus/test'

const FETCHED_EMAILS_WITH_THE_PREPARED_FINDER = ['--mailbox', 'fetched', '--finder', 'prepared']
const NO_DATABASE = 'file:///nowhere/database'

test('fetched emails with the prepared finder end startCommand with one line', () => {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ['src/startCommand.ts', ...FETCHED_EMAILS_WITH_THE_PREPARED_FINDER],
    {
      encoding: 'utf8',
      env: { ...process.env, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', DATABASE_URL: NO_DATABASE },
    },
  )
  expect(status).toBe(1)
  expect(stdout).toBe('')
  expect(stderr).toContain('only knows the invented emails')
  expect(stderr.trim().split('\n')).toHaveLength(1)
})
