import { expect, test } from 'vite-plus/test'
import { chooseDatabase } from './databaseChoice.ts'

test.each([{}, { DATABASE_URL: '' }, { DATABASE_URL: '  ' }])(
  'without an address the database is in the data folder: %o',
  (environment) => {
    expect(chooseDatabase(environment)).toEqual({ outcome: 'chosen', kind: 'data-folder' })
  },
)

test.each([
  'postgres://mia@db.example/requests?sslmode=verify-full',
  'postgresql://mia:some-password@db.example:5432/requests?application_name=requests&sslmode=verify-full',
  'postgres://mia@localhost/requests',
  'postgres://mia:some@password@LOCALHOST:5433/requests',
  'postgres://mia@127.0.0.1:5432/requests',
  'postgres://127.8.9.10',
  'postgres://mia@127.255.249.199:5432/requests',
  'postgres://mia@[::1]:5432/requests',
])('uses the Postgres server at %s', (address) => {
  expect(chooseDatabase({ DATABASE_URL: address })).toEqual({ outcome: 'chosen', kind: 'postgres', address })
})

test('uses another folder when the address is a file address', () => {
  const address = 'file:///tmp/requests'
  expect(chooseDatabase({ DATABASE_URL: address })).toEqual({ outcome: 'chosen', kind: 'other-folder', address })
})

test('refuses any other address without repeating it, because it can hold a password', () => {
  const choice = chooseDatabase({ DATABASE_URL: 'mysql://mia:some-password@db.example' })
  expect(choice).toEqual({ outcome: 'failed', reason: expect.stringContaining('postgres://') })
  expect(JSON.stringify(choice)).not.toMatch(/some-password|db\.example/)
})

test.each([
  'postgres://mia:some-password@db.example/requests',
  'postgres://mia:some-password@db.example/requests?sslmode=require',
  'postgres://mia:some-password@db.example/requests?sslmode=verify-ca',
  'postgres://mia:some-password@db.example/requests?ssl=true',
  'postgres://mia:some-password@db.example/requests?SSLMODE=verify-full',
  'postgres://mia:some-password@db.example/requests#?sslmode=verify-full',
  'postgres://mia:some-password@db.example/localhost',
  'postgres://localhost:some-password@db.example/requests',
  'postgres://127.0.0.1.db.example/requests',
  'postgres://localhost.db.example/requests',
  'postgres://mia:some-password@127.999.1.1/requests',
  'postgres://mia:some-password@127.0.0.256/requests',
  'postgres://mia:some-password@/requests',
  'postgres:///requests',
])('never sends emails without a checked encryption to another computer: %s', (address) => {
  const choice = chooseDatabase({ DATABASE_URL: address })
  expect(choice).toEqual({ outcome: 'failed', reason: expect.stringContaining('sslmode=verify-full') })
  expect(JSON.stringify(choice)).not.toMatch(/some-password|db\.example|mia/)
})

test.each([
  ['postgres://db.example/requests?sslmode=verify-full&sslmode=disable', 'sslmode'],
  ['postgres://db.example/requests?sslmode=verify-full&sslmode=no-verify', 'sslmode'],
  ['postgres://db.example/requests?sslmode=verify-full&ssl%6Dode=disable', 'sslmode'],
  ['postgres://localhost/requests?sslmode=disable', 'sslmode'],
  ['postgres://localhost/requests?sslmode=no-verify', 'sslmode'],
  ['postgres://localhost/requests?ssl=no-verify', 'sslmode'],
  ['postgres://db.example/requests?sslmode=verify-full&uselibpqcompat=true', 'uselibpqcompat'],
  ['postgres://localhost/requests?host=db.example', 'host'],
  ['postgres://localhost/requests?%68ost=db.example', 'host'],
  ['postgres://localhost/requests?application_name=a&host=db.example', 'host'],
  ['postgres://localhost/requests?ho\nst=db.example', 'host'],
])('refuses settings that switch the protection off or name another server: %s', (address, setting) => {
  const choice = chooseDatabase({ DATABASE_URL: address })
  expect(choice).toEqual({ outcome: 'failed', reason: expect.stringContaining(setting) })
  expect(JSON.stringify(choice)).not.toContain('db.example')
})
