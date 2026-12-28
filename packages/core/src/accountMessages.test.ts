import { expect, test } from 'vite-plus/test'
import { NO_SIGN_IN_NEEDED, readAccountAnswer, SIGN_IN_NEEDED } from './accountMessages.ts'

const mailbox = { fetchedAt: null, hasMore: false, isFetching: true, needsSignIn: false, problem: null }
const signedIn = { outcome: 'signed-in', address: 'mia@firm.example', mailbox }

test.each([NO_SIGN_IN_NEEDED, SIGN_IN_NEEDED, signedIn])('the page reads what the server says: %o', (answer) => {
  expect(readAccountAnswer(JSON.stringify(answer))).toEqual(answer)
})

test.each(['', '{ broken', '{}', '{"outcome":"signed-in"}', '{"outcome":"other"}'])(
  'an answer that cannot be read is no answer: %s',
  (text) => {
    expect(readAccountAnswer(text)).toBeNull()
  },
)
