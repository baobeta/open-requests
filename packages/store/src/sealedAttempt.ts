import { hkdfSync } from 'node:crypto'
import { readSignInAttempt, writeSignInAttempt, type SignInAttempt } from '@open-requests/core/signInAttempt'
import { openToken, sealToken, type TokenKeys } from './sealedToken.ts'

const ONLY_FOR_STARTED_SIGN_INS = 'open-requests started sign-in v1'
const NO_SALT = ''
const KEY_LENGTH_IN_BYTES = 32

const deriveKey = (tokenKey: string): string =>
  Buffer.from(
    hkdfSync('sha256', Buffer.from(tokenKey, 'base64'), NO_SALT, ONLY_FOR_STARTED_SIGN_INS, KEY_LENGTH_IN_BYTES),
  ).toString('base64')

export const sealAttempt = (attempt: SignInAttempt, tokenKey: string): string =>
  sealToken(writeSignInAttempt(attempt), ONLY_FOR_STARTED_SIGN_INS, deriveKey(tokenKey))

export const openAttempt = (sealed: string, { tokenKey, tokenKeyBefore }: TokenKeys): SignInAttempt | null => {
  const opened = openToken(sealed, ONLY_FOR_STARTED_SIGN_INS, {
    tokenKey: deriveKey(tokenKey),
    tokenKeyBefore: tokenKeyBefore === null ? null : deriveKey(tokenKeyBefore),
  })
  return opened.outcome === 'opened' ? readSignInAttempt(opened.token) : null
}
