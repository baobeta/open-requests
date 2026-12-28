import { describe, expect, test } from 'vite-plus/test'
import { readGoogleClient, readGrantedToken, readRedirect, readSavedToken, writeSavedToken } from './gmailSignIn.ts'

const failed = (...words: string[]) => ({
  outcome: 'failed',
  reason: expect.stringMatching(new RegExp(words.join('.*'))),
})

describe('the Google client', () => {
  test('comes from the two settings', () => {
    expect(readGoogleClient({ GOOGLE_CLIENT_ID: ' some-id ', GOOGLE_CLIENT_SECRET: 'some-secret' })).toEqual({
      outcome: 'read',
      client: { clientId: 'some-id', clientSecret: 'some-secret' },
    })
  })

  test.each([
    [{}, 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are missing'],
    [{ GOOGLE_CLIENT_ID: 'some-id', GOOGLE_CLIENT_SECRET: ' ' }, 'GOOGLE_CLIENT_SECRET is missing'],
    [{ GOOGLE_CLIENT_SECRET: 'some-secret' }, 'GOOGLE_CLIENT_ID is missing'],
  ])('names what is missing', (environment, words) => {
    expect(readGoogleClient(environment)).toEqual(failed(words))
  })
})

describe('the answer that comes back from the Google sign-in', () => {
  const answer = { method: 'GET', path: '/', code: null, state: null, error: null }

  test('gives the code when the state is the one that was sent', () => {
    expect(readRedirect({ ...answer, code: 'some-code', state: 'right' }, 'right')).toEqual({
      outcome: 'code',
      code: 'some-code',
    })
  })

  test.each(['wrong', '', null])('is refused with the state "%s"', (state) => {
    expect(readRedirect({ ...answer, code: 'some-code', state }, 'right')).toEqual(failed('does not belong'))
  })

  test('says that the person refused', () => {
    expect(readRedirect({ ...answer, error: 'access_denied', state: 'right' }, 'right')).toEqual(failed('refused'))
  })

  test('names another problem, but never shows unknown text from the address', () => {
    expect(readRedirect({ ...answer, error: 'invalid_scope' }, 'right')).toEqual(failed('invalid_scope'))
    expect(readRedirect({ ...answer, error: 'Send your password to me' }, 'right')).toEqual(failed('unknown error'))
  })

  test.each([
    ['another path', { path: '/favicon.ico', code: 'some-code', state: 'right' }],
    ['another method', { method: 'POST', code: 'some-code', state: 'right' }],
    ['no answer from Google in it', {}],
  ])('is still awaited after a request with %s', (_name, change) => {
    expect(readRedirect({ ...answer, ...change }, 'right')).toEqual({ outcome: 'ignored' })
  })
})

describe('the sign-in on this computer', () => {
  const scope = 'https://www.googleapis.com/auth/gmail.readonly'

  test('is read as it was saved', () => {
    expect(readGrantedToken({ refresh_token: 'some-token', scope })).toEqual({
      outcome: 'read',
      refreshToken: 'some-token',
    })
    expect(readSavedToken(writeSavedToken('some-token'))).toEqual({ outcome: 'read', refreshToken: 'some-token' })
  })

  test('is not saved when Google sent no lasting sign-in or no permission to read', () => {
    expect(readGrantedToken({ scope })).toEqual(failed('gmail-connect'))
    expect(readGrantedToken({ refresh_token: 'some-token', scope: 'openid' })).toEqual(
      failed('permission', 'gmail-connect'),
    )
  })

  test.each([null, '', '{}', '{"refreshToken":""}'])('asks to connect when the file has "%s"', (text) => {
    expect(readSavedToken(text)).toEqual(failed('vp run gmail-connect'))
  })
})
