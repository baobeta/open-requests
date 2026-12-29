import { describe, expect, test } from 'vite-plus/test'
import { decideReadiness, type ChecksOfMailboxes } from './health.ts'

const NOW = new Date('2026-11-12T09:00:00.000Z')
const CURRENT = { outcome: 'current' } as const
const failed = { outcome: 'failed', reason: 'The database could not be opened (ECONNREFUSED)' } as const

const checks: ChecksOfMailboxes = {
  checkEveryMinutes: 15,
  nextDue: { outcome: 'read', nextDueAt: null },
  signOfLife: { outcome: 'read', aliveAt: '2026-11-12T08:59:45.000Z' },
}

const decide = (change: Partial<ChecksOfMailboxes> = {}) => decideReadiness(CURRENT, { ...checks, ...change }, NOW)

describe('the page is ready', () => {
  test.each([
    ['no check is planned', null, null],
    ['the next check is planned for later', '2026-11-12T09:05:00.000Z', null],
    ['a check is due at this moment', '2026-11-12T09:00:00.000Z', 0],
    ['a check has waited for a minute and a half', '2026-11-12T08:58:29.600Z', 90],
    ['a check has waited for three times its pause', '2026-11-12T08:15:00.000Z', 2700],
  ])('when %s', (_name, nextDueAt, oldestDueCheckInSeconds) => {
    expect(decide({ nextDue: { outcome: 'read', nextDueAt } })).toEqual({
      cause: null,
      answer: { isReady: true, oldestDueCheckInSeconds },
    })
  })

  test.each([
    ['the worker was seen two minutes ago', { outcome: 'read', aliveAt: '2026-11-12T08:58:00.000Z' } as const],
    ['the clock of the worker is a little ahead', { outcome: 'read', aliveAt: '2026-11-12T09:00:05.000Z' } as const],
    ['the clock of the worker is two minutes ahead', { outcome: 'read', aliveAt: '2026-11-12T09:02:00.000Z' } as const],
    ['the page checks the emails itself, so there is no worker', null],
  ])('when %s', (_name, signOfLife) => {
    expect(decide({ signOfLife }).answer).toMatchObject({ isReady: true })
  })
})

describe('the page is not ready, and says only the kind of the problem', () => {
  test('when the database does not answer', () => {
    const expected = { cause: failed.reason, answer: { isReady: false, problem: 'database' } }
    expect(decideReadiness(failed, checks, NOW)).toEqual(expected)
    expect(decide({ nextDue: failed })).toEqual(expected)
    expect(decide({ signOfLife: failed })).toEqual(expected)
  })

  test('when the database is behind the program', () => {
    expect(decideReadiness({ outcome: 'behind', missingCount: 2 }, { ...checks, nextDue: failed }, NOW)).toEqual({
      cause: expect.stringContaining('behind this program by 2 migrations'),
      answer: { isReady: false, problem: 'migrations' },
    })
  })

  test('when the worker was not seen for more than two minutes', () => {
    expect(decide({ signOfLife: { outcome: 'read', aliveAt: '2026-11-12T08:57:59.000Z' } })).toEqual({
      cause: 'The worker gave its last sign of life 121 seconds ago',
      answer: { isReady: false, problem: 'worker' },
    })
  })

  test('when the last sign of the worker lies in the future, because it could hide that the worker stopped', () => {
    expect(decide({ signOfLife: { outcome: 'read', aliveAt: '2026-11-12T09:02:01.000Z' } })).toEqual({
      cause:
        'The last sign of life of the worker is 121 seconds in the future. Compare the clocks of the page and the worker',
      answer: { isReady: false, problem: 'worker' },
    })
  })

  test('when the database is newer than the program', () => {
    expect(decideReadiness({ outcome: 'ahead' }, checks, NOW)).toEqual({
      cause: expect.stringContaining('The database is newer than this program'),
      answer: { isReady: false, problem: 'migrations' },
    })
  })

  test('when no worker ever ran', () => {
    expect(decide({ signOfLife: { outcome: 'read', aliveAt: null } })).toEqual({
      cause: 'The worker never gave a sign of life',
      answer: { isReady: false, problem: 'worker' },
    })
  })

  test('when a check has waited for more than three times its pause, and then says how long', () => {
    const nextDue = { outcome: 'read', nextDueAt: '2026-11-12T08:14:59.000Z' } as const
    const expected = {
      cause: 'The oldest check of a mailbox has waited for 2701 seconds, and at most 2700 are normal',
      answer: { isReady: false, problem: 'late-checks', oldestDueCheckInSeconds: 2701 },
    }
    expect(decide({ nextDue })).toEqual(expected)
    expect(decide({ nextDue, signOfLife: null })).toEqual(expected)
    expect(decide({ nextDue, checkEveryMinutes: 60 }).answer).toMatchObject({ isReady: true })
  })
})
