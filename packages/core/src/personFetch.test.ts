import { describe, expect, test } from 'vite-plus/test'
import { readAccountAnswer } from './accountMessages.ts'
import { buildFetchWish, describeMailbox, describeProblemOfFetch, mayFetchNow, NOT_FETCHING } from './personFetch.ts'

const lastFetch = {
  fetchedAt: '2026-11-12T09:00:00.000Z',
  query: 'label:"Clients" newer_than:30d',
  label: 'Clients',
  threadIds: ['a'],
  hasMore: false,
}
const connection = { needsSignIn: false, lastFetch }
const at = (time: string) => new Date(`2026-11-12T${time}.000Z`)

describe('a new fetch', () => {
  test('may start without an earlier one, and 5 minutes after the last one', () => {
    expect(mayFetchNow({ ...connection, lastFetch: null }, false, at('09:00:00'))).toEqual({ outcome: 'allowed' })
    expect(mayFetchNow(connection, false, at('09:05:00'))).toEqual({ outcome: 'allowed' })
  })

  test.each([
    ['another one is running', connection, true, '10:00:00', 'already'],
    ['the last one is less than 5 minutes old', connection, false, '09:04:59', '5 minutes'],
    ['Google refused the sign-in', { ...connection, needsSignIn: true }, false, '10:00:00', 'Sign in again'],
  ])('does not start when %s, and says why', (_name, known, isFetching, time, words) => {
    expect(mayFetchNow(known, isFetching, at(time))).toEqual({
      outcome: 'not-started',
      reason: expect.stringContaining(words),
    })
  })

  test('starts when the last one seems to be in the future, because a clock was changed', () => {
    expect(mayFetchNow(connection, false, at('08:00:00'))).toEqual({ outcome: 'allowed' })
  })

  test('asks only for the label of the server, and for as many threads as the tool can show', () => {
    expect(buildFetchWish({ label: 'Clients' })).toEqual({
      query: 'label:"Clients" newer_than:30d',
      label: 'Clients',
      limit: 200,
    })
  })
})

describe('what the page learns about the mailbox', () => {
  test('is the time of the last fetch, and whether one is running', () => {
    expect(describeMailbox(connection, NOT_FETCHING)).toEqual({
      fetchedAt: lastFetch.fetchedAt,
      hasMore: false,
      isFetching: false,
      needsSignIn: false,
      problem: null,
    })
    expect(describeMailbox({ ...connection, lastFetch: null }, { isFetching: true, problem: null })).toMatchObject({
      fetchedAt: null,
      isFetching: true,
    })
  })

  test('is that a sign-in is needed when there is no connection', () => {
    expect(describeMailbox(null, NOT_FETCHING)).toMatchObject({ needsSignIn: true, fetchedAt: null })
  })

  test('can be read by the page', () => {
    const answer = {
      outcome: 'signed-in',
      address: 'mia@firm.example',
      mailbox: describeMailbox(connection, { isFetching: false, problem: 'Try again later' }),
    }
    expect(readAccountAnswer(JSON.stringify(answer))).toEqual(answer)
  })
})

test.each([
  [{ status: 429 }, 'limits'],
  [{ status: 401, answer: { error: 'invalid_client' } }, 'person who runs this tool'],
  [{ status: 403, answer: { error: { errors: [{ reason: 'accessNotConfigured' }] } } }, 'person who runs this tool'],
  [{ status: 403, answer: { error: { errors: [{ reason: 'domainPolicy' }] } } }, 'administrator'],
  [{ status: 400, answer: { error: 'invalid_grant' } }, 'Sign in again'],
  [{ code: 'TimeoutError' }, 'could not be reached'],
])('a problem of Google is told in words for the page: %o', (problem, words) => {
  const text = describeProblemOfFetch(problem)
  expect(text).toContain(words)
  expect(text).not.toMatch(/vp run|--|\.env/)
})
