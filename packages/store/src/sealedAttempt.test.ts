import { randomBytes } from 'node:crypto'
import { describe, expect, test } from 'vite-plus/test'
import type { SignInAttempt } from '@open-requests/core/signInAttempt'
import { openAttempt, sealAttempt } from './sealedAttempt.ts'
import { openToken, sealToken } from './sealedToken.ts'

const KEY_LENGTH_IN_BYTES = 32
const makeKey = (): string => randomBytes(KEY_LENGTH_IN_BYTES).toString('base64')

const tokenKey = makeKey()
const keys = { tokenKey, tokenKeyBefore: null }

const attempt: SignInAttempt = {
  state: 'some-state',
  codeVerifier: 'some-verifier',
  nonce: 'some-nonce',
  askedForPermission: false,
  createdAt: '2026-11-12T09:00:00.000Z',
}

const changeOneByte = (part: string, index: number): string => {
  const bytes = Buffer.from(part, 'base64url')
  bytes.writeUInt8(bytes.readUInt8(index) ^ 1, index)
  return bytes.toString('base64url')
}

test('a started sign-in opens as it was sealed, and nobody can read it in between', () => {
  const sealed = sealAttempt(attempt, tokenKey)
  expect(openAttempt(sealed, keys)).toEqual(attempt)
  const [, , content = ''] = sealed.split('.')
  for (const secret of ['some-state', 'some-verifier', 'some-nonce']) {
    expect(sealed).not.toContain(secret)
    expect(Buffer.from(content, 'base64url').toString('latin1')).not.toContain(secret)
  }
  expect(sealAttempt(attempt, tokenKey)).not.toBe(sealed)
})

test('a sealed sign-in fits into a cookie, also with the longest proof', () => {
  const longest = { ...attempt, state: 'a'.repeat(43), codeVerifier: 'a'.repeat(128), nonce: 'a'.repeat(43) }
  expect(sealAttempt(longest, tokenKey)).toMatch(/^[\w.-]{1,1000}$/)
})

test('a sign-in that started before the key was changed can still be finished', () => {
  const sealed = sealAttempt(attempt, tokenKey)
  expect(openAttempt(sealed, { tokenKey: makeKey(), tokenKeyBefore: tokenKey })).toEqual(attempt)
  expect(openAttempt(sealed, { tokenKey: makeKey(), tokenKeyBefore: null })).toBeNull()
  expect(openAttempt(sealed, { tokenKey: makeKey(), tokenKeyBefore: makeKey() })).toBeNull()
})

describe('a sealed sign-in does not open', () => {
  test.each([
    ['nonce', 1, 0],
    ['content', 2, 0],
    ['content', 2, 40],
  ])('after a change of its %s', (_name, part, index) => {
    const parts = sealAttempt(attempt, tokenKey).split('.')
    const changed = parts.map((text, position) => (position === part ? changeOneByte(text, index) : text))
    expect(openAttempt(changed.join('.'), keys)).toBeNull()
  })

  test.each(['', 'v1', 'v1..', 'some-state'])('when it was never sealed: "%s"', (text) => {
    expect(openAttempt(text, keys)).toBeNull()
  })

  test('when it was sealed for something else, and it cannot be used for something else', () => {
    const text = JSON.stringify(attempt)
    expect(openAttempt(sealToken(text, 'sign-in', tokenKey), keys)).toBeNull()
    expect(openToken(sealAttempt(attempt, tokenKey), 'sign-in', keys)).toMatchObject({ outcome: 'failed' })
  })
})
