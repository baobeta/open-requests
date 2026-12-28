import { spawnSync } from 'node:child_process'
import { expect, test } from 'vite-plus/test'

const NO_DATABASE = 'file:///nowhere/database'
const LONGEST_TEST_IN_MILLISECONDS = 30_000
const LONGEST_RUN_IN_MILLISECONDS = 20_000

test.each([
  ['fetched', 'Unknown mailbox: fetched'],
  ['gmail', 'needs a sign-in in the page'],
  ['other', 'Unknown mailbox: other'],
])('the mailbox %s ends listCommand with one line', { timeout: LONGEST_TEST_IN_MILLISECONDS }, (mailbox, words) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, ['src/listCommand.ts', '--mailbox', mailbox], {
    encoding: 'utf8',
    timeout: LONGEST_RUN_IN_MILLISECONDS,
    killSignal: 'SIGKILL',
    env: { ...process.env, DATABASE_URL: NO_DATABASE },
  })
  expect(status).toBe(1)
  expect(stdout).toBe('')
  expect(stderr).toContain(words)
  expect(stderr.trim().split('\n')).toHaveLength(1)
})
