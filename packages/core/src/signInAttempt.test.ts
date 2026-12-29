import { expect, test } from 'vite-plus/test'
import {
  MOST_REMEMBERED_SIGN_INS,
  readSignInAttempt,
  takeSignIn,
  writeSignInAttempt,
  type SignInAttempt,
  type UsedSignIn,
} from './signInAttempt.ts'

const STARTED_AT = '2026-11-12T09:00:00.000Z'
const IN_TIME = new Date('2026-11-12T09:05:00.000Z')
const LATER = new Date('2026-11-12T09:10:00.001Z')

const attempt: SignInAttempt = {
  state: 'some-state',
  codeVerifier: 'some-verifier',
  nonce: 'some-nonce',
  askedForPermission: true,
  createdAt: STARTED_AT,
}

test('a started sign-in is read back as it was written', () => {
  expect(readSignInAttempt(writeSignInAttempt(attempt))).toEqual(attempt)
})

test.each([
  '',
  'not json',
  'null',
  '[]',
  JSON.stringify({ ...attempt, state: '' }),
  JSON.stringify({ ...attempt, createdAt: 'yesterday' }),
  JSON.stringify({ ...attempt, askedForPermission: undefined }),
])('a text that is not a whole started sign-in is not one: %s', (text) => {
  expect(readSignInAttempt(text)).toBeNull()
})

test('a sign-in can be used once, and another one is not touched by that', () => {
  const first = takeSignIn([], 'some-state', IN_TIME)
  expect(first).toMatchObject({ isFirstUse: true })
  expect(takeSignIn(first.used, 'some-state', IN_TIME)).toEqual({ isFirstUse: false, used: first.used })
  expect(takeSignIn(first.used, 'other-state', IN_TIME)).toMatchObject({ isFirstUse: true })
})

test('a used sign-in is forgotten when it would be too late anyway', () => {
  const { used } = takeSignIn([], 'some-state', IN_TIME)
  expect(takeSignIn(used, 'other-state', LATER).used).toEqual([{ state: 'other-state', usedAt: LATER.toISOString() }])
})

test('only so many used sign-ins are remembered, and the oldest is forgotten first', () => {
  const usedAt = IN_TIME.toISOString()
  const many = Array.from({ length: MOST_REMEMBERED_SIGN_INS }, (_, index): UsedSignIn => ({
    state: `state-${index}`,
    usedAt,
  }))
  const { used } = takeSignIn(many, 'newest', IN_TIME)
  expect(used).toHaveLength(MOST_REMEMBERED_SIGN_INS)
  expect(used[0]?.state).toBe('state-1')
  expect(used.at(-1)?.state).toBe('newest')
})
