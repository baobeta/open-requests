import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vite-plus/test'
import { DRAFTS_FILE, LAST_FETCH_FILE, THREADS_FILE, TOKEN_FILE } from './mailFiles.ts'

const WORKSPACE_ROOT = fileURLToPath(new URL('../../../', import.meta.url))

test('fetched emails, drafts of older versions and the sign-in are kept in the data folder of the workspace', () => {
  expect(
    [LAST_FETCH_FILE, THREADS_FILE, TOKEN_FILE, DRAFTS_FILE].map((file) => relative(WORKSPACE_ROOT, file)),
  ).toEqual([
    'data/mail/last-fetch.json',
    'data/mail/threads.json',
    'data/mail/gmail-token.json',
    'data/drafts/drafts.json',
  ])
})
