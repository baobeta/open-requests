import { expect, test } from 'vite-plus/test'
import {
  describeDeletion,
  describeEmailUse,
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
  isPlanned: true,
}
const emailUse = { label: 'Clients', checkEveryMinutes: 15, keepEmailsDays: 90, isSentToClaude: false }
const signedIn = { outcome: 'signed-in', personId: 'id-of-mia', address: 'mia@firm.example', emailUse, mailbox }

test.each([NO_SIGN_IN_NEEDED, needSignIn(emailUse), signedIn])('the page reads what the server says: %o', (answer) => {
  expect(readAccountAnswer(JSON.stringify(answer))).toEqual(answer)
})

test.each(['', '{ broken', '{}', '{"outcome":"signed-in"}', '{"outcome":"other"}'])(
  'an answer that cannot be read is no answer: %s',
  (text) => {
    expect(readAccountAnswer(text)).toBeNull()
  },
)

test('the page learns what happens with the emails, and nothing about the price', () => {
  const settings = { label: 'Clients', checkEveryMinutes: 15, keepEmailsDays: 90, aiFinder: null }
  expect(describeEmailUse(settings)).toEqual(emailUse)
  const price = { inputCentsPerMillion: 10, outputCentsPerMillion: 50, largeRequest: null }
  const aiFinder = { finder: 'claude-haiku-5-5', price, centsPerPersonAndDay: 20, centsPerDay: 50 }
  expect(describeEmailUse({ ...settings, aiFinder })).toEqual({ ...emailUse, isSentToClaude: true })
})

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
