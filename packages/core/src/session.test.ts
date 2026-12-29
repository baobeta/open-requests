import { describe, expect, test } from 'vite-plus/test'
import {
  ATTEMPT_COOKIE,
  decideSession,
  decideVisit,
  findLimitsOfEnded,
  forgetSession,
  MOST_REMEMBERED_SESSIONS,
  rememberSession,
  SESSION_COOKIE,
  wasJustKnown,
  type KnownSession,
} from './session.ts'

const at = (time: string) => `2026-11-12T${time}.000Z`
const decide = (createdAt: string, lastUsedAt: string, now: string) =>
  decideSession({ createdAt: at(createdAt), lastUsedAt: at(lastUsedAt) }, new Date(at(now)))

describe('a session', () => {
  test.each([
    ['right after the sign-in', '09:00:00', '09:00:00', '09:00:00'],
    ['shortly before one hour without use', '09:00:00', '09:00:00', '09:59:59'],
    ['shortly before 8 hours when it is used', '09:00:00', '16:30:00', '16:59:59'],
  ])('is valid %s', (_name, createdAt, lastUsedAt, now) => {
    expect(decide(createdAt, lastUsedAt, now)).toMatchObject({ outcome: 'valid' })
  })

  test.each([
    ['after one hour without use', '09:00:00', '09:00:00', '10:00:00'],
    ['after 8 hours, also when it was just used', '09:00:00', '16:59:59', '17:00:00'],
  ])('has ended %s', (_name, createdAt, lastUsedAt, now) => {
    expect(decide(createdAt, lastUsedAt, now)).toEqual({ outcome: 'ended' })
  })

  test('has ended when its times cannot be read', () => {
    const broken = { createdAt: 'some time', lastUsedAt: at('09:00:00') }
    expect(decideSession(broken, new Date(at('09:00:00')))).toEqual({ outcome: 'ended' })
  })

  test('writes its last use at most once a minute', () => {
    expect(decide('09:00:00', '09:10:00', '09:10:59')).toEqual({ outcome: 'valid', mustWriteUse: false })
    expect(decide('09:00:00', '09:10:00', '09:11:00')).toEqual({ outcome: 'valid', mustWriteUse: true })
  })
})

test('a visit ends with its session, or when the address is not on the list any more', () => {
  const session = { createdAt: at('09:00:00'), lastUsedAt: at('09:00:00') }
  const visit = { session, person: { personId: 'some-id', address: 'Mia@firm.example' } }
  const now = new Date(at('09:30:00'))
  const signInAddresses = ['mia@firm.example']
  expect(decideVisit(visit, { signInAddresses }, now)).toEqual({ outcome: 'valid', mustWriteUse: true })
  expect(decideVisit(visit, { signInAddresses: ['tom@firm.example'] }, now)).toEqual({ outcome: 'ended' })
  expect(decideVisit(visit, { signInAddresses }, new Date(at('10:00:00')))).toEqual({ outcome: 'ended' })
})

test('what counts as ended can be found by its times', () => {
  expect(findLimitsOfEnded(new Date(at('17:00:00')))).toEqual({
    lastUseOfSession: at('16:00:00'),
    startOfSession: at('09:00:00'),
  })
})

describe('a session that was just known', () => {
  const remember = (known: KnownSession[], tokenHash: string, time: string) =>
    rememberSession(known, tokenHash, new Date(at(time)))
  const isKnownAt = (known: KnownSession[], tokenHash: string, time: string) =>
    wasJustKnown(known, tokenHash, new Date(at(time)))

  test('is remembered for five minutes after its last use, and another one is not', () => {
    const once = remember([], 'hash-of-mia', '09:00:00')
    expect(isKnownAt(once, 'hash-of-mia', '09:04:59')).toBe(true)
    expect(isKnownAt(once, 'hash-of-mia', '09:05:00')).toBe(false)
    expect(isKnownAt(once, 'hash-of-tom', '09:00:00')).toBe(false)
    const again = remember(once, 'hash-of-mia', '09:04:00')
    expect(again).toHaveLength(1)
    expect(isKnownAt(again, 'hash-of-mia', '09:08:59')).toBe(true)
  })

  test('is not remembered any more when it ended, and the others are', () => {
    const both = remember(remember([], 'hash-of-mia', '09:00:00'), 'hash-of-tom', '09:00:00')
    const left = forgetSession(both, 'hash-of-mia')
    expect(isKnownAt(left, 'hash-of-mia', '09:00:00')).toBe(false)
    expect(isKnownAt(left, 'hash-of-tom', '09:00:00')).toBe(true)
  })

  test('leaves no trace after its time', () => {
    const known = remember(remember([], 'hash-of-mia', '09:00:00'), 'hash-of-tom', '09:05:00')
    expect(known).toEqual([{ tokenHash: 'hash-of-tom', knownAt: at('09:05:00') }])
  })

  test('is one of only so many, and the one that was not used for the longest time is forgotten first', () => {
    const many = Array.from({ length: MOST_REMEMBERED_SESSIONS }, (_, index): KnownSession => ({
      tokenHash: `hash-${index}`,
      knownAt: at('09:00:00'),
    }))
    const known = remember(remember(many, 'hash-0', '09:01:00'), 'newest', '09:01:00')
    expect(known).toHaveLength(MOST_REMEMBERED_SESSIONS)
    expect(isKnownAt(known, 'hash-1', '09:01:00')).toBe(false)
    for (const kept of ['hash-0', 'hash-2', 'newest']) expect(isKnownAt(known, kept, '09:01:00')).toBe(true)
  })
})

describe('the cookies', () => {
  const attributes = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' }

  test('of the session cannot be read by a script and only go to this address, for at most 8 hours', () => {
    expect(SESSION_COOKIE).toEqual({ name: '__Host-session', attributes: { ...attributes, maxAge: 28_800 } })
  })

  test('of a started sign-in live longer than its 5 minutes, so a late answer can be told that it is late', () => {
    expect(ATTEMPT_COOKIE).toEqual({ name: '__Host-sign-in', attributes: { ...attributes, maxAge: 3600 } })
  })
})
