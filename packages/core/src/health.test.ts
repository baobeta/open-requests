import { describe, expect, test } from 'vite-plus/test'
import { decideReadiness } from './health.ts'

const NOW = new Date('2026-11-12T09:00:00.000Z')
const CURRENT = { outcome: 'current' } as const
const NOTHING_PLANNED = { outcome: 'read', nextDueAt: null } as const
const failed = { outcome: 'failed', reason: 'The database could not be opened (ECONNREFUSED)' } as const

describe('the page is ready', () => {
  test.each([
    ['no check is planned', null, null],
    ['the next check is planned for later', '2026-11-12T09:05:00.000Z', null],
    ['a check is due at this moment', '2026-11-12T09:00:00.000Z', 0],
    ['a check has waited for a minute and a half', '2026-11-12T08:58:29.600Z', 90],
  ])('when %s', (_name, nextDueAt, oldestDueCheckInSeconds) => {
    expect(decideReadiness(CURRENT, { outcome: 'read', nextDueAt }, NOW)).toEqual({
      cause: null,
      answer: { isReady: true, oldestDueCheckInSeconds },
    })
  })
})

describe('the page is not ready, and says only the kind of the problem', () => {
  test('when the database does not answer', () => {
    const expected = { cause: failed.reason, answer: { isReady: false, problem: 'database' } }
    expect(decideReadiness(failed, NOTHING_PLANNED, NOW)).toEqual(expected)
    expect(decideReadiness(CURRENT, failed, NOW)).toEqual(expected)
  })

  test('when the database is behind the program', () => {
    expect(decideReadiness({ outcome: 'behind', missingCount: 2 }, failed, NOW)).toEqual({
      cause: expect.stringContaining('behind this program by 2 migrations'),
      answer: { isReady: false, problem: 'migrations' },
    })
  })
})
