import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { readSecretFiles } from './readSecretFiles.ts'

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'open-requests-secret-files-'))
})
afterEach(() => rm(folder, { recursive: true }))

test('each secret is read from the file that its setting names', async () => {
  const path = join(folder, 'some-file')
  await writeFile(path, 'some-secret\n')
  const text = { outcome: 'read', text: 'some-secret\n' }
  expect(await readSecretFiles({ TOKEN_KEY_FILE: ` ${path} `, DATABASE_URL_FILE: path })).toEqual({
    TOKEN_KEY: text,
    DATABASE_URL: text,
  })
})

test('nothing is read when no file is named, or when the command does not use the secret', async () => {
  expect(await readSecretFiles({ TOKEN_KEY_FILE: ' ' })).toEqual({})
  expect(await readSecretFiles({ TOKEN_KEY_FILE: folder }, ['DATABASE_URL'])).toEqual({})
})

test('a file that cannot be read is a failure that does not tell its path', async () => {
  expect(await readSecretFiles({ TOKEN_KEY_FILE: join(folder, 'missing'), ANTHROPIC_API_KEY_FILE: folder })).toEqual({
    TOKEN_KEY: { outcome: 'failed', reason: 'ENOENT' },
    ANTHROPIC_API_KEY: { outcome: 'failed', reason: 'EISDIR' },
  })
})
