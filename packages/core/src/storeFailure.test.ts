import { expect, test } from 'vite-plus/test'
import {
  describeBlockedLock,
  describeBusyDatabase,
  describeTableFailure,
  describeUnopenedDatabase,
} from './storeFailure.ts'

test('names the table and the cause', () => {
  expect(describeTableFailure('mark', '23514')).toEqual({
    outcome: 'failed',
    reason: 'The database refused to read or write the table mark (23514)',
  })
})

test('says why the database could not be opened', () => {
  expect(describeUnopenedDatabase('ECONNREFUSED')).toEqual({
    outcome: 'failed',
    reason: 'The database could not be opened (ECONNREFUSED)',
  })
})

test('says what to do when another program keeps the database busy', () => {
  expect(describeBusyDatabase('database.lock')).toEqual({
    outcome: 'failed',
    reason:
      'Another program is using the database at this moment. Try again in a few seconds. If this does not help, stop all commands of this tool and remove the files database.lock and database.lock.removal next to the folder of the database, if they are there',
  })
})

test('says what to do when something else has the name of the lock file', () => {
  expect(describeBlockedLock('database.lock')).toEqual({
    outcome: 'failed',
    reason:
      'The database could not be opened, because database.lock next to the folder of the database is not a file of this tool. Move it away or remove it, then try again',
  })
})
