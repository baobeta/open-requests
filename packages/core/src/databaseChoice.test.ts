import { expect, test } from 'vite-plus/test'
import { chooseDatabase } from './databaseChoice.ts'

test.each([{}, { DATABASE_URL: '' }, { DATABASE_URL: '  ' }])(
  'without an address the database is in the data folder: %o',
  (environment) => {
    expect(chooseDatabase(environment)).toEqual({ outcome: 'chosen', kind: 'data-folder' })
  },
)

test.each(['postgres://mia@db.example/requests', 'postgresql://mia@db.example/requests'])(
  'uses the Postgres server at %s',
  (address) => {
    expect(chooseDatabase({ DATABASE_URL: address })).toEqual({ outcome: 'chosen', kind: 'postgres', address })
  },
)

test('uses another folder when the address is a file address', () => {
  const address = 'file:///tmp/requests'
  expect(chooseDatabase({ DATABASE_URL: address })).toEqual({ outcome: 'chosen', kind: 'other-folder', address })
})

test('refuses any other address without repeating it, because it can hold a password', () => {
  const choice = chooseDatabase({ DATABASE_URL: 'mysql://mia:some-password@db.example' })
  expect(choice).toEqual({ outcome: 'failed', reason: expect.stringContaining('postgres://') })
  expect(JSON.stringify(choice)).not.toMatch(/some-password|db\.example/)
})
