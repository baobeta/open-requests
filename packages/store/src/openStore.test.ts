import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vite-plus/test'
import { openPeople, openStore, readDatabaseChoice } from './openStore.ts'

test('opens the store of a mailbox without touching the disk', async () => {
  expect(await openStore({ DATABASE_URL: 'file:///nowhere/database' }, 'invented')).toMatchObject({ outcome: 'opened' })
})

test('says when the address of the database is not usable', async () => {
  expect(await openStore({ DATABASE_URL: 'mysql://db.example' }, 'invented')).toMatchObject({ outcome: 'failed' })
  expect(await openStore({ DATABASE_URL: 'file://%' }, 'invented')).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('The database could not be opened'),
  })
})

test('opens the people without touching the disk, or says why not', async () => {
  expect(await openPeople({ DATABASE_URL: 'file:///nowhere/database' })).toMatchObject({ outcome: 'opened' })
  expect(await openPeople({ DATABASE_URL: 'mysql://db.example' })).toMatchObject({ outcome: 'failed' })
})

test('the address of the database can come from a file, for every command', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'open-requests-address-'))
  const path = join(folder, 'address')
  const address = 'postgres://some-user:some-password@127.0.0.1:1/nowhere'
  await writeFile(path, `${address}\n`)
  expect(await readDatabaseChoice({ DATABASE_URL_FILE: path })).toEqual({
    outcome: 'chosen',
    kind: 'postgres',
    address,
  })
  const missing = await openStore({ DATABASE_URL_FILE: join(folder, 'missing') }, 'invented')
  expect(missing).toEqual({ outcome: 'failed', reason: 'The file in DATABASE_URL_FILE cannot be read (ENOENT)' })
  await rm(folder, { recursive: true })
})
