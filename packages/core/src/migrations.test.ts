import { expect, test } from 'vite-plus/test'
import { compareMigrations, describeMigrated, findOldDatabase } from './migrations.ts'

const KNOWN = [100, 200, 300]

test.each([
  ['nothing was ever added', null, { outcome: 'behind', missingCount: 3 }],
  ['one is missing', 200, { outcome: 'behind', missingCount: 1 }],
  ['all are there', 300, { outcome: 'current' }],
  ['a newer program added one more', 400, { outcome: 'current' }],
])('a database where %s is known as such', (_name, lastMigration, state) => {
  expect(compareMigrations(lastMigration, KNOWN)).toEqual(state)
})

test('a database that is behind is refused with the command that helps', () => {
  expect(findOldDatabase({ outcome: 'behind', missingCount: 1 })).toEqual({
    outcome: 'failed',
    reason:
      'The database is behind this program by 1 migration. Stop the page and the worker, run vp run migrate once and start them again',
  })
  expect(findOldDatabase({ outcome: 'behind', missingCount: 2 })?.reason).toContain('by 2 migrations.')
})

test('a database that is current or does not answer is not called old', () => {
  expect(findOldDatabase({ outcome: 'current' })).toBeNull()
  expect(findOldDatabase({ outcome: 'failed', reason: 'The database could not be opened (ECONNREFUSED)' })).toBeNull()
})

test('the person who migrates learns what happened', () => {
  expect(describeMigrated(0)).toBe('The database was up to date already')
  expect(describeMigrated(6)).toBe('The database is up to date now. 6 migrations were added')
})
