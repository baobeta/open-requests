import { spawnSync } from 'node:child_process'
import { expect, test } from 'vite-plus/test'

const NO_DATABASE = 'file:///nowhere/database'

test.each([
  ['fetched', 'Unknown mailbox: fetched'],
  ['gmail', 'needs a sign-in in the page'],
  ['other', 'Unknown mailbox: other'],
])('the mailbox %s ends listCommand with one line', (mailbox, words) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, ['src/listCommand.ts', '--mailbox', mailbox], {
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: NO_DATABASE },
  })
  expect(status).toBe(1)
  expect(stdout).toBe('')
  expect(stderr).toContain(words)
  expect(stderr.trim().split('\n')).toHaveLength(1)
})
