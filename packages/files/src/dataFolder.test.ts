import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vite-plus/test'
import { DRAFTS_FILE } from './draftStore.ts'
import { THREADS_FILE, TOKEN_FILE } from './mailFiles.ts'

const WORKSPACE_ROOT = fileURLToPath(new URL('../../../', import.meta.url))

test('drafts, fetched emails and the sign-in are kept in the data folder of the workspace', () => {
  expect([DRAFTS_FILE, THREADS_FILE, TOKEN_FILE].map((file) => relative(WORKSPACE_ROOT, file))).toEqual([
    'data/drafts/drafts.json',
    'data/mail/threads.json',
    'data/mail/gmail-token.json',
  ])
})
