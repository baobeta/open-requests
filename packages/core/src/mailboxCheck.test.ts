import { describe, expect, test } from 'vite-plus/test'
import { EVERY_THREAD_IS_GONE, UNKNOWN_GMAIL_ANSWER } from './gmailFetch.ts'
import { LONGEST_ANSWER_OF_GOOGLE_IN_SECONDS, PAUSE_IN_MINUTES } from './googleProblem.ts'
import {
  chooseCheckingProgram,
  findLateSince,
  mustReadEverything,
  chooseKindOfFetch,
  describeBackgroundChecks,
  chooseWorkerPause,
  lockJob,
  LONGEST_CHECK_IN_MINUTES,
  mayCheckMailbox,
  nameProblemOfCheck,
  planAfterNewSignIn,
  planAfterProblem,
  planFirstCheck,
  planNextCheck,
  planNextTry,
  reportEndOfCheck,
  reportLostDatabase,
  type ProblemOfCheck,
} from './mailboxCheck.ts'

const at = (time: string, day = '12') => new Date(`2026-11-${day}T${time}.000Z`)
const NOW = at('10:00:00')
const settings = { checkEveryMinutes: 15, label: 'Clients', signInAddresses: ['mia@firm.example'] }
const LASTING: ProblemOfCheck[] = ['sign-in', 'firm', 'client', 'disabled']
const PASSING: ProblemOfCheck[] = [
  'too-fast',
  'unreachable',
  'unknown-answer',
  'too-slow',
  'emails-gone',
  'database',
  'unexpected',
]

describe('a check that failed', () => {
  test.each([
    [0, '10:01:00'],
    [1, '10:02:00'],
    [2, '10:04:00'],
    [3, '10:08:00'],
    [4, '10:16:00'],
  ])('is tried again after a growing pause: %i earlier tries', (earlierTries, time) => {
    expect(planNextTry(earlierTries, 'unreachable', NOW)).toEqual({
      outcome: 'planned',
      dueAt: at(time).toISOString(),
    })
  })

  test('is not tried again forever', () => {
    expect(planNextTry(5, 'unreachable', NOW)).toEqual({ outcome: 'not-planned' })
    expect(planNextTry(50, 'unreachable', NOW)).toEqual({ outcome: 'not-planned' })
  })

  test.each(LASTING)('is not tried again when trying cannot help: %s', (problem) => {
    expect(planNextTry(0, problem, NOW)).toEqual({ outcome: 'not-planned' })
  })

  test.each(PASSING)('is tried again when the problem can pass: %s', (problem) => {
    expect(planNextTry(0, problem, NOW)).toMatchObject({ outcome: 'planned' })
  })
})

describe('what is planned after a problem', () => {
  const visitedToday = at('08:00:00').toISOString()

  test('is the next try, and it is counted', () => {
    expect(planAfterProblem({ tries: 1, problem: 'too-fast' }, settings, visitedToday, NOW)).toEqual({
      tries: 2,
      dueAt: at('10:02:00').toISOString(),
    })
  })

  test('is the usual check when all tries are used, so a long problem at Google does not end the checks', () => {
    const plan = planAfterProblem({ tries: 5, problem: 'unreachable' }, settings, visitedToday, NOW)
    expect(plan).toEqual({ tries: 6, dueAt: at('10:15:00').toISOString() })
  })

  test('is nothing when all tries are used and the person does not come any more', () => {
    const longAgo = '2026-10-20T08:00:00.000Z'
    expect(planAfterProblem({ tries: 5, problem: 'unreachable' }, settings, longAgo, NOW).dueAt).toBeNull()
  })

  test.each(LASTING)('is nothing when only a person can solve it: %s', (problem) => {
    expect(planAfterProblem({ tries: 0, problem }, settings, visitedToday, NOW).dueAt).toBeNull()
  })
})

describe('the next check of a mailbox', () => {
  test('comes after the time in the settings', () => {
    const visitedToday = at('08:00:00').toISOString()
    expect(planNextCheck(settings, visitedToday, NOW)).toEqual({
      outcome: 'planned',
      dueAt: at('10:15:00').toISOString(),
    })
    expect(planNextCheck({ checkEveryMinutes: 60 }, visitedToday, NOW)).toEqual({
      outcome: 'planned',
      dueAt: at('11:00:00').toISOString(),
    })
  })

  test('comes only for people who opened the page in the last 14 days', () => {
    expect(planNextCheck(settings, '2026-10-29T10:00:00.001Z', NOW)).toMatchObject({ outcome: 'planned' })
    expect(planNextCheck(settings, '2026-10-29T10:00:00.000Z', NOW)).toEqual({ outcome: 'not-planned' })
  })

  test.each([
    [0, '10:00:00'],
    [0.5, '10:07:30'],
    [0.999, '10:14:59'],
  ])('is somewhere inside the first interval when a worker starts: %d', (offset, time) => {
    expect(planFirstCheck(settings, offset, NOW).slice(0, 19)).toBe(at(time).toISOString().slice(0, 19))
  })
})

describe('a mailbox may be checked', () => {
  const person = { address: 'mia@firm.example', lastOpenedAt: at('08:00:00').toISOString(), needsSignIn: false }

  test('when the person may sign in, gave the permission and comes to the page', () => {
    expect(mayCheckMailbox(person, settings, NOW)).toBe(true)
  })

  test.each([
    ['Google ended the permission', { needsSignIn: true }],
    ['nobody opened the page for 14 days', { lastOpenedAt: '2026-10-29T10:00:00.000Z' }],
    ['the address was taken off the list', { address: 'tom@firm.example' }],
  ])('but not when %s', (_name, change) => {
    expect(mayCheckMailbox({ ...person, ...change }, settings, NOW)).toBe(false)
  })
})

describe('what is read from Gmail', () => {
  const lastFetch = {
    fetchedAt: at('09:45:00').toISOString(),
    query: 'label:"Clients" newer_than:30d',
    label: 'Clients',
    threadIds: ['a', 'b'],
    hasMore: false,
    leftOutCount: 0,
    withoutTextCount: 0,
    leftOutIds: [],
    withoutTextOf: {},
  }
  const connection = {
    lastFetch,
    historyId: '1000',
    fullFetchAt: at('10:00:01', '05').toISOString(),
    storedIds: ['b', 'a', 'older'],
  }
  const oneMoment = 1

  test('is only what changed since the last check', () => {
    expect(chooseKindOfFetch(connection, settings, NOW)).toEqual({ kind: 'changes', historyId: '1000', lastFetch })
  })

  test.each([
    ['nothing was fetched before', { lastFetch: null }],
    ['the last fetch did not note where Gmail was', { historyId: null }],
    ['nobody knows when everything was read', { fullFetchAt: null }],
    ['the settings name another label', { lastFetch: { ...lastFetch, query: 'label:"Projects" newer_than:30d' } }],
    ['a saved thread cannot be read any more', { storedIds: ['a'] }],
    ['everything was read 7 days ago', { fullFetchAt: at('10:00:00', '05').toISOString() }],
    ['the clock was changed', { fullFetchAt: new Date(NOW.getTime() + oneMoment).toISOString() }],
  ])('is everything when %s', (_name, change) => {
    expect(chooseKindOfFetch({ ...connection, ...change }, settings, NOW)).toEqual({ kind: 'full' })
  })
})

describe('the problem of a check', () => {
  test.each<[string, Parameters<typeof nameProblemOfCheck>[0], ProblemOfCheck]>([
    ['Google refuses the sign-in', { outcome: 'refused', problem: { status: 401 } }, 'sign-in'],
    ['Google does not answer', { outcome: 'refused', problem: { code: 'ECONNREFUSED' } }, 'unreachable'],
    ['the time is over', { outcome: 'stopped' }, 'too-slow'],
    ['every email is gone', EVERY_THREAD_IS_GONE, 'emails-gone'],
    ['Gmail sends an unknown form', UNKNOWN_GMAIL_ANSWER, 'unknown-answer'],
  ])('has a short name when %s', (_name, end, problem) => {
    expect(nameProblemOfCheck(end)).toBe(problem)
  })
})

describe('what a worker tells in the terminal', () => {
  test('is the number of the job and the kind of the problem', () => {
    expect(reportEndOfCheck('some-job', { outcome: 'problem', problem: 'too-fast' })).toBe(
      'The check some-job failed (too-fast)',
    )
    expect(reportEndOfCheck('some-job', { outcome: 'failed', reason: 'The disk is full' })).toBe(
      'The check some-job could not be saved (The disk is full)',
    )
    expect(reportEndOfCheck('some-job', { outcome: 'job-lost' })).toMatch(/^The check some-job .*saved nothing/)
  })

  test.each(['checked', 'not-allowed', 'token-replaced', 'interrupted'] as const)(
    'is nothing when all is well: %s',
    (outcome) => {
      expect(reportEndOfCheck('some-job', { outcome })).toBeNull()
    },
  )
})

describe('a worker without work', () => {
  const longest = 5_000

  test('waits until the next check is due, but not longer than it was told', () => {
    expect(chooseWorkerPause(at('10:00:02').toISOString(), longest, NOW)).toBe(2_000)
    expect(chooseWorkerPause(at('10:15:00').toISOString(), longest, NOW)).toBe(longest)
    expect(chooseWorkerPause(null, longest, NOW)).toBe(longest)
  })

  test('always waits a moment, so it never asks the database again and again', () => {
    expect(chooseWorkerPause(at('09:00:00').toISOString(), longest, NOW)).toBe(1_000)
  })
})

test('a worker that cannot use the database says which step failed and why', () => {
  const failure = { outcome: 'failed' as const, reason: 'The disk is full' }
  expect(reportLostDatabase('plan-checks', failure)).toBe('The checks could not be planned (The disk is full)')
  expect(reportLostDatabase('read-next-check', failure)).toBe('The next check could not be read (The disk is full)')
})

test('a check that runs as long as it may, and then still waits for Google, ends before another worker gets its job', () => {
  const longestCheck = LONGEST_CHECK_IN_MINUTES + PAUSE_IN_MINUTES + LONGEST_ANSWER_OF_GOOGLE_IN_SECONDS / 60
  const lockInMinutes = (Date.parse(lockJob(NOW)) - NOW.getTime()) / 60_000
  expect(longestCheck).toBeLessThan(lockInMinutes)
})

test('a mailbox whose person signed in again during the check is checked at once with the new sign-in', () => {
  expect(planAfterNewSignIn(NOW)).toBe(NOW.toISOString())
})

test.each([
  [1, 'every minute'],
  [15, 'every 15 minutes'],
  [60, 'every hour'],
  [90, 'every 90 minutes'],
  [120, 'every 2 hours'],
  [1440, 'every 24 hours'],
])('people read how often their emails are checked: %s minutes', (minutes, words) => {
  expect(describeBackgroundChecks({ checkEveryMinutes: minutes })).toContain(` ${words} in the background`)
})

test('one program can open a database in a folder, so the page checks there, and the worker on a server', () => {
  expect(chooseCheckingProgram({ isFolder: true })).toBe('page')
  expect(chooseCheckingProgram({ isFolder: false })).toBe('worker')
})

test('a check is late when it waits for longer than the time between two checks', () => {
  expect(findLateSince({ checkEveryMinutes: 15 }, new Date('2026-11-20T09:00:00.000Z'))).toBe(
    '2026-11-20T08:45:00.000Z',
  )
})

test.each([
  ['read', false],
  ['too-old', true],
  ['failed', true],
  ['refused', false],
  ['stopped', false],
] as const)('changes that ended with “%s” lead to a check that reads everything: %s', (outcome, expected) => {
  expect(mustReadEverything({ outcome })).toBe(expected)
})
