import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { readTokenKeyFile } from './tokenKeyFile.ts'

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'open-requests-key-file-'))
})
afterEach(() => rm(folder, { recursive: true }))

test('the key of a Docker secret is read from its file', async () => {
  const path = join(folder, 'token-key')
  await writeFile(path, 'some-key\n')
  expect(await readTokenKeyFile({ TOKEN_KEY_FILE: ` ${path} ` })).toEqual({ outcome: 'read', text: 'some-key\n' })
})

test('nothing is read when no file is named', async () => {
  expect(await readTokenKeyFile({})).toBeNull()
  expect(await readTokenKeyFile({ TOKEN_KEY_FILE: ' ' })).toBeNull()
})

test('a file that cannot be read is a failure that does not tell its path', async () => {
  const missing = await readTokenKeyFile({ TOKEN_KEY_FILE: join(folder, 'missing') })
  expect(missing).toEqual({ outcome: 'failed', reason: 'ENOENT' })
  expect(await readTokenKeyFile({ TOKEN_KEY_FILE: folder })).toEqual({ outcome: 'failed', reason: 'EISDIR' })
})
