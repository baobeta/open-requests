import { describe, expect, test } from 'vite-plus/test'
import { readAccountAnswer } from './accountMessages.ts'
import {
  buildFetchWish,
  describeFetch,
  describeMailbox,
  describeProblemOfFetch,
  forgetOtherLabel,
  mayFetchNow,
  mustFetchOtherLabel,
  NOT_FETCHING,
} from './personFetch.ts'

const lastFetch = {
  fetchedAt: '2026-11-12T09:00:00.000Z',
  query: 'label:"Clients" newer_than:30d',
  label: 'Clients',
  threadIds: ['a'],
  hasMore: false,
  leftOutCount: 2,
  withoutTextCount: 1,
  leftOutIds: ['b', 'c'],
  withoutTextOf: { a: 1 },
}
const connection = { needsSignIn: false, grantedAt: '2026-11-12T08:00:00.000Z', lastFetch }
const failedAt = (time: string) => ({
  isFetching: false,
  problem: 'Try again later',
  startedAt: at(time).toISOString(),
})
const at = (time: string) => new Date(`2026-11-12T${time}.000Z`)

describe('a new fetch', () => {
  test('may start without an earlier one, and 5 minutes after the last one', () => {
    expect(mayFetchNow({ ...connection, lastFetch: null }, NOT_FETCHING, at('09:00:00'))).toEqual({
      outcome: 'allowed',
    })
    expect(mayFetchNow(connection, NOT_FETCHING, at('09:05:00'))).toEqual({ outcome: 'allowed' })
  })

  test.each([
    ['another one is running', connection, { ...NOT_FETCHING, isFetching: true }, '10:00:00', 'already'],
    ['the last one is less than 5 minutes old', connection, NOT_FETCHING, '09:04:59', '5 minutes'],
    ['Google refused the sign-in', { ...connection, needsSignIn: true }, NOT_FETCHING, '10:00:00', 'Sign in again'],
    ['one failed that started less than a minute ago', connection, failedAt('10:00:00'), '10:00:59', '1 minute'],
    ['the first one just failed', { ...connection, lastFetch: null }, failedAt('10:00:00'), '10:00:00', '1 minute'],
  ])('does not start when %s, and says why', (_name, known, state, time, words) => {
    expect(mayFetchNow(known, state, at(time))).toEqual({
      outcome: 'not-started',
      reason: expect.stringContaining(words),
    })
  })

  test('may start one minute after one that failed, or at once after a new sign-in', () => {
    expect(mayFetchNow(connection, failedAt('10:00:00'), at('10:01:00'))).toEqual({ outcome: 'allowed' })
    const signedInAgain = { ...connection, grantedAt: at('10:00:20').toISOString() }
    expect(mayFetchNow(signedInAgain, failedAt('10:00:00'), at('10:00:20'))).toEqual({ outcome: 'allowed' })
  })

  test('starts when the last one seems to be in the future, because a clock was changed', () => {
    expect(mayFetchNow(connection, NOT_FETCHING, at('08:00:00'))).toEqual({ outcome: 'allowed' })
    expect(mayFetchNow(connection, failedAt('10:00:00'), at('09:30:00'))).toEqual({ outcome: 'allowed' })
  })

  test('asks only for the label of the server, and for as many threads as the tool can show', () => {
    expect(buildFetchWish({ label: 'Clients' })).toEqual({
      query: 'label:"Clients" newer_than:30d',
      label: 'Clients',
      limit: 200,
    })
  })
})

test('a fetch is noted with its question and its list, and without any email', () => {
  const { fetchedAt, query, label, ...list } = lastFetch
  const read = { ...list, threads: [{ id: 'a', emails: [] }], historyId: '1000' }
  expect(describeFetch(read, { query, label }, fetchedAt)).toEqual(lastFetch)
})

describe('a server that reads another label than before', () => {
  test('fetches at once, because the last fetch says nothing about the new label', () => {
    const soon = at('09:00:10')
    expect(mustFetchOtherLabel(connection, { label: 'Clients' })).toBe(false)
    expect(mustFetchOtherLabel(connection, { label: 'Projects' })).toBe(true)
    expect(mayFetchNow(forgetOtherLabel(connection, { label: 'Clients' }), NOT_FETCHING, soon)).toMatchObject({
      outcome: 'not-started',
    })
    expect(mayFetchNow(forgetOtherLabel(connection, { label: 'Projects' }), NOT_FETCHING, soon)).toEqual({
      outcome: 'allowed',
    })
  })

  test('does not start the first fetch by itself', () => {
    expect(mustFetchOtherLabel({ ...connection, lastFetch: null }, { label: 'Projects' })).toBe(false)
  })
})

describe('what the page learns about the mailbox', () => {
  test('is the time of the last fetch, and whether one is running', () => {
    expect(describeMailbox(connection, NOT_FETCHING, at('10:00:00'))).toEqual({
      fetchedAt: lastFetch.fetchedAt,
      hasMore: false,
      leftOutCount: 2,
      isFetching: false,
      needsSignIn: false,
      problem: null,
      nextFetchAt: null,
    })
    expect(
      describeMailbox({ ...connection, lastFetch: null }, { ...NOT_FETCHING, isFetching: true }, at('10:00:00')),
    ).toMatchObject({
      fetchedAt: null,
      isFetching: true,
    })
  })

  test('is when the next fetch may start, as long as that is not now', () => {
    const nextFetch = (state = NOT_FETCHING, time = '09:01:00') =>
      describeMailbox(connection, state, at(time)).nextFetchAt
    expect(nextFetch()).toBe(at('09:05:00').toISOString())
    expect(nextFetch(NOT_FETCHING, '09:05:00')).toBeNull()
    expect(nextFetch(NOT_FETCHING, '08:00:00')).toBeNull()
    expect(nextFetch(failedAt('10:00:00'), '10:00:30')).toBe(at('10:01:00').toISOString())
    expect(nextFetch(failedAt('09:04:30'), '09:04:40')).toBe(at('09:05:30').toISOString())
  })

  test('is that a sign-in is needed when there is no connection', () => {
    expect(describeMailbox(null, NOT_FETCHING, at('10:00:00'))).toMatchObject({ needsSignIn: true, fetchedAt: null })
  })

  test('can be read by the page', () => {
    const answer = {
      outcome: 'signed-in',
      personId: 'id-of-mia',
      address: 'mia@firm.example',
      label: 'Clients',
      mailbox: describeMailbox(connection, failedAt('10:00:00'), at('10:00:30')),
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
