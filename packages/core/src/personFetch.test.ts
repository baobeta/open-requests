import { describe, expect, test } from 'vite-plus/test'
import { readAccountAnswer } from './accountMessages.ts'
import type { JobState } from './mailboxCheck.ts'
import {
  buildFetchWish,
  describeCheck,
  describeFetch,
  describeMailbox,
  mayFetchNow,
  mustStartForOtherLabel,
  NOT_FETCHING,
  planAfterSignIn,
  showStartedCheck,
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
  isPlanned: true,
  problem: 'Try again later',
  lastFailedTryAt: at(time).toISOString(),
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
  const startAt = (time: string, known = connection, state = NOT_FETCHING, label = 'Projects') =>
    mustStartForOtherLabel(known, state, { label }, at(time))

  test('checks by itself, and as rarely as after a click', () => {
    expect(startAt('09:05:00')).toBe(true)
    expect(startAt('09:04:59')).toBe(false)
    expect(startAt('10:00:30', connection, failedAt('10:00:00'))).toBe(false)
    expect(startAt('10:00:00', connection, { ...NOT_FETCHING, isFetching: true })).toBe(false)
  })

  test('does not check by itself for the same label, and not for the first time', () => {
    expect(startAt('10:00:00', connection, NOT_FETCHING, 'Clients')).toBe(false)
    expect(
      mustStartForOtherLabel({ ...connection, lastFetch: null }, NOT_FETCHING, { label: 'Projects' }, at('10:00:00')),
    ).toBe(false)
  })
})

test('a check that was just started is shown as running, without the problem from before', () => {
  expect(showStartedCheck({ ...failedAt('10:00:00'), isPlanned: false })).toEqual({
    ...failedAt('10:00:00'),
    isFetching: true,
    problem: null,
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
      isPlanned: true,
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
      emailUse: { label: 'Clients', checkEveryMinutes: 15, keepEmailsDays: 90, isSentToClaude: false },
      mailbox: describeMailbox(connection, failedAt('10:00:00'), at('10:00:30')),
    }
    expect(readAccountAnswer(JSON.stringify(answer))).toEqual(answer)
  })
})

const checkedJob: JobState = {
  dueAt: at('10:15:00').toISOString(),
  lockedUntil: null,
  isAskedByPerson: false,
  lastProblem: null,
  lastTriedAt: at('10:00:00').toISOString(),
}

describe('a check in the background', () => {
  test('that ended well does not hold back the next one, for example for another label', () => {
    expect(describeCheck(checkedJob, at('10:00:10'))).toEqual(NOT_FETCHING)
  })

  const running = { ...checkedJob, dueAt: null, lockedUntil: at('10:10:00').toISOString() }
  const wanted = { ...checkedJob, dueAt: at('10:06:00').toISOString(), isAskedByPerson: true }
  const NOT_STARTED = expect.stringContaining('has not started yet')

  test('runs as long as a worker has it, and shows no problem from before', () => {
    const failedBefore: JobState = { ...running, lastProblem: 'unreachable' }
    expect(describeCheck(failedBefore, at('10:09:59'))).toEqual({
      isFetching: true,
      isPlanned: true,
      problem: null,
      lastFailedTryAt: at('10:00:00').toISOString(),
    })
    expect(describeCheck(failedBefore, at('10:10:00'))).toMatchObject({ isFetching: false })
  })

  test('counts as running from the click on, before a worker takes it', () => {
    expect(describeCheck(wanted, at('10:06:00'))).toMatchObject({ isFetching: true, problem: null })
    expect(describeCheck(wanted, at('10:05:59'))).toMatchObject({ isFetching: false })
    expect(describeCheck({ ...wanted, isAskedByPerson: false }, at('10:06:00'))).toMatchObject({ isFetching: false })
  })

  test('that nobody starts for 5 minutes is told, because the worker does not run', () => {
    expect(describeCheck(wanted, at('10:10:59'))).toMatchObject({ isFetching: true })
    const forgotten = describeCheck(wanted, at('10:11:00'))
    expect(forgotten).toMatchObject({ isFetching: false, problem: NOT_STARTED })
    expect(mayFetchNow(connection, forgotten, at('10:11:00'))).toEqual({ outcome: 'not-started', reason: NOT_STARTED })
  })

  test('that was planned and is 5 minutes late is told too, although nobody clicked', () => {
    expect(describeCheck(checkedJob, at('10:19:59'))).toMatchObject({ isFetching: false, problem: null })
    expect(describeCheck(checkedJob, at('10:20:00'))).toMatchObject({ isFetching: false, problem: NOT_STARTED })
    expect(describeCheck({ ...checkedJob, lastProblem: 'unreachable' }, at('10:20:00'))).toMatchObject({
      problem: NOT_STARTED,
    })
  })

  test('that broke off with its worker is told when no other worker goes on with it', () => {
    expect(describeCheck(running, at('10:14:59'))).toMatchObject({ isFetching: false, problem: null })
    expect(describeCheck(running, at('10:15:00'))).toMatchObject({ isFetching: false, problem: NOT_STARTED })
  })

  test('that a worker took late still counts as running', () => {
    const lateStart: JobState = { ...wanted, lockedUntil: at('10:20:00').toISOString() }
    expect(describeCheck(lateStart, at('10:12:00'))).toMatchObject({ isFetching: true, problem: null })
  })

  test('that has no next time is not planned, so the page does not promise one', () => {
    const forbidden: JobState = { ...checkedJob, dueAt: null, lastProblem: 'firm' }
    expect(describeCheck(checkedJob, at('10:01:00')).isPlanned).toBe(true)
    expect(describeCheck(running, at('10:01:00')).isPlanned).toBe(true)
    expect(describeCheck(forbidden, at('10:01:00')).isPlanned).toBe(false)
    expect(describeMailbox(connection, describeCheck(forbidden, at('10:01:00')), at('10:01:00')).isPlanned).toBe(false)
  })

  test('that nobody planned yet is quiet', () => {
    expect(describeCheck(null, at('10:00:00'))).toEqual(NOT_FETCHING)
  })

  test.each<[JobState['lastProblem'], string]>([
    ['too-fast', 'limits'],
    ['client', 'person who runs this tool'],
    ['disabled', 'person who runs this tool'],
    ['firm', 'administrator'],
    ['sign-in', 'Sign in again'],
    ['unreachable', 'could not be reached'],
    ['unknown-answer', 'does not know'],
    ['emails-gone', 'gone before'],
    ['too-slow', 'took too long'],
    ['database', 'could not be fetched and saved'],
    ['unexpected', 'could not be fetched and saved'],
  ])('that failed is told in words for the page: %s', (lastProblem, words) => {
    const { problem } = describeCheck({ ...checkedJob, lastProblem }, at('10:01:00'))
    expect(problem).toContain(words)
    expect(problem).not.toMatch(/vp run|--|\.env/)
  })
})

describe('after a sign-in', () => {
  const settings = { checkEveryMinutes: 15 }
  const planAt = (
    time: string,
    known: Parameters<typeof planAfterSignIn>[0] = connection,
    job: JobState | null = null,
  ) => planAfterSignIn(known, describeCheck(job, at(time)), settings, at(time))

  test('the emails are checked at once', () => {
    const now = { dueAt: at('10:00:00').toISOString(), isAskedByPerson: true }
    expect(planAt('10:00:00', { ...connection, lastFetch: null })).toEqual(now)
    expect(planAt('10:00:00')).toEqual(now)
  })

  test('they are checked at once also when the last check failed for a reason that only a person can solve', () => {
    const forbidden: JobState = { ...checkedJob, dueAt: null, lastProblem: 'firm' }
    expect(planAt('10:01:00', connection, forbidden)).toMatchObject({ isAskedByPerson: true })
  })

  test('they are checked at the usual time when they are fresh, so many sign-ins do not flood Google', () => {
    expect(planAt('09:04:00')).toEqual({ dueAt: at('09:19:00').toISOString(), isAskedByPerson: false })
  })
})
