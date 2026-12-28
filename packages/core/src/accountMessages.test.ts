import { expect, test } from 'vite-plus/test'
import {
  describeDeletion,
  needSignIn,
  NO_SIGN_IN_NEEDED,
  readAccountAnswer,
  readDeletionAnswer,
} from './accountMessages.ts'

const mailbox = {
  fetchedAt: null,
  hasMore: false,
  leftOutCount: 0,
  isFetching: true,
  needsSignIn: false,
  problem: null,
  nextFetchAt: null,
}
const signedIn = { outcome: 'signed-in', personId: 'id-of-mia', address: 'mia@firm.example', label: 'Clients', mailbox }

test.each([NO_SIGN_IN_NEEDED, needSignIn('Clients'), signedIn])('the page reads what the server says: %o', (answer) => {
  expect(readAccountAnswer(JSON.stringify(answer))).toEqual(answer)
})

test.each(['', '{ broken', '{}', '{"outcome":"signed-in"}', '{"outcome":"other"}'])(
  'an answer that cannot be read is no answer: %s',
  (text) => {
    expect(readAccountAnswer(text)).toBeNull()
  },
)

test('after deleting, the page tells the person about a permission that is still at Google', () => {
  const withdrawn = describeDeletion({ outcome: 'withdrawn' })
  expect(withdrawn).toEqual({ outcome: 'deleted', notice: null })
  const stillThere = describeDeletion({ outcome: 'failed', cause: '503' })
  expect(stillThere).toEqual({
    outcome: 'deleted',
    notice: expect.stringContaining('myaccount.google.com/permissions'),
  })
  for (const answer of [withdrawn, stillThere]) expect(readDeletionAnswer(JSON.stringify(answer))).toEqual(answer)
  expect(readDeletionAnswer('Not found')).toBeNull()
})
