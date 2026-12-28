import { mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { readMailFile, writeMailFile } from './mailFiles.ts'

const PERMISSION_BITS = 0o777

let directory = ''

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'open-requests-mail-'))
})

afterEach(() => rm(directory, { recursive: true, force: true }))

const permissionsOf = async (path: string): Promise<number> => (await stat(path)).mode & PERMISSION_BITS

test('only the owner of the computer account can read a saved file', async () => {
  const path = join(directory, 'mail', 'threads.json')
  expect(await writeMailFile(path, 'text')).toEqual({ outcome: 'saved' })
  expect(await readMailFile(path)).toBe('text')
  expect(await permissionsOf(path)).toBe(0o600)
  expect(await permissionsOf(join(directory, 'mail'))).toBe(0o700)
})

test('a file that others could read is closed when it is saved again', async () => {
  const path = join(directory, 'threads.json')
  await writeFile(path, 'old', { mode: 0o644 })
  await writeMailFile(path, 'new')
  expect(await readMailFile(path)).toBe('new')
  expect(await permissionsOf(path)).toBe(0o600)
  expect(await readdir(directory)).toEqual(['threads.json'])
})

test('a missing file is no error', async () => {
  expect(await readMailFile(join(directory, 'nothing.json'))).toBeNull()
})

test('says when a file cannot be written', async () => {
  const blocked = join(directory, 'file')
  await writeFile(blocked, '')
  expect(await writeMailFile(join(blocked, 'threads.json'), 'text')).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('could not be written'),
  })
})
