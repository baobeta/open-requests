import { expect, test } from 'vite-plus/test'
import { openStore } from './openStore.ts'

test('opens the store of a mailbox without touching the disk', () => {
  expect(openStore({ DATABASE_URL: 'file:///nowhere/database' }, 'invented')).toMatchObject({ outcome: 'opened' })
})

test('says when the address of the database is not usable', () => {
  expect(openStore({ DATABASE_URL: 'mysql://db.example' }, 'invented')).toMatchObject({ outcome: 'failed' })
  expect(openStore({ DATABASE_URL: 'file://%' }, 'invented')).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('The database could not be opened'),
  })
})
