import { spawnSync } from 'node:child_process'
import { expect, test } from 'vite-plus/test'

const run = (command: string, ...options: string[]) =>
  spawnSync(process.execPath, [`src/shell/${command}.ts`, ...options], {
    encoding: 'utf8',
    env: { ...process.env, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' },
  })

test.each([
  ['connecting without a Google client', 'gmailConnectCommand', [], 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are missing'],
  ['fetching without a Google client', 'gmailFetchCommand', [], 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are missing'],
  ['a limit that is too high', 'gmailFetchCommand', ['--limit', '500'], '--limit must be a whole number from 1 to 200'],
  ['a label together with a query', 'gmailFetchCommand', ['--label', 'Clients', '--query', 'is:unread'], 'either --label or --query'],
  ['an unknown option', 'gmailFetchCommand', ['--lmit', '5'], "Unknown option '--lmit'"],
])('%s ends with one line and no stack trace', (_name, command, options, words) => {
  const { status, stderr } = run(command, ...options)
  expect(status).toBe(1)
  expect(stderr).toContain(words)
  expect(stderr.trim().split('\n')).toHaveLength(1)
})

test.each([
  ['the prepared finder', 'listCommand', ['--mailbox', 'fetched', '--finder', 'prepared'], 'only knows the invented emails'],
  ['an unknown mailbox', 'listCommand', ['--mailbox', 'other'], 'Unknown mailbox: other'],
  ['the prepared finder', 'startCommand', ['--mailbox', 'fetched', '--finder', 'prepared'], 'only knows the invented emails'],
  ['the prepared finder', 'mcpCommand', ['--mailbox', 'fetched', '--finder', 'prepared'], 'only knows the invented emails'],
])('fetched emails with %s end %s with one line', (_name, command, options, words) => {
  const { status, stdout, stderr } = run(command, ...options)
  expect(status).toBe(1)
  expect(stdout).toBe('')
  expect(stderr).toContain(words)
  expect(stderr.trim().split('\n')).toHaveLength(1)
})
