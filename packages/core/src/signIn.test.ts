import { describe, expect, test } from 'vite-plus/test'
import { SIGN_IN_REFUSALS, type SignInRefusal } from './accountView.ts'
import type { SignInAttempt } from './people.ts'
import {
  belongsToThisBrowser,
  buildSignInWish,
  decideSignIn,
  decideWithoutToken,
  describeRefusedAddress,
  describeWithdrawal,
  mustWithdrawPermission,
  readAnswerQuery,
  readGrant,
  readIdentity,
  readSignInAnswer,
  refuseIdentity,
  reportRefusal,
  tellEndedPermission,
  type Refused,
  type SignInAnswer,
} from './signIn.ts'

const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'
const STARTED_AT = '2026-11-12T09:00:00.000Z'
const IN_TIME = new Date('2026-11-12T09:05:00.000Z')
const TOO_LATE = new Date('2026-11-12T09:05:00.001Z')

const attempt: SignInAttempt = {
  stateHash: 'some-hash',
  codeVerifier: 'some-verifier',
  nonce: 'some-nonce',
  askedForPermission: false,
  createdAt: STARTED_AT,
}

const refused = (refusal: SignInRefusal): Refused => ({ outcome: 'refused', refusal })

describe('the request to Google', () => {
  const secrets = { state: 'some-state', nonce: 'some-nonce', codeChallenge: 'some-proof' }
  const settings = { publicAddress: 'https://requests.firm.example' }

  test('asks who the person is and for read access to Gmail, and carries the state, the nonce and the proof', () => {
    expect(buildSignInWish(settings, secrets, false)).toEqual({
      redirectAddress: 'https://requests.firm.example/api/sign-in/answer',
      scopes: ['openid', 'email', GMAIL_SCOPE],
      asksForPermission: false,
      ...secrets,
    })
  })

  test('asks for the permission screen only when it must', () => {
    expect(buildSignInWish(settings, secrets, true)).toMatchObject({ asksForPermission: true })
  })
})

describe('the answer that comes back from Google', () => {
  const answer: SignInAnswer = { state: 'some-state', stateInCookie: 'some-state', code: 'some-code', error: null }

  test('gives the code within 5 minutes', () => {
    expect(readSignInAnswer(answer, attempt, IN_TIME)).toEqual({ outcome: 'code', code: 'some-code', attempt })
  })

  test('is refused after 5 minutes', () => {
    expect(readSignInAnswer(answer, attempt, TOO_LATE)).toEqual(refused('too-late'))
  })

  test('is too late also when the person refused', () => {
    const refusedByPerson = { ...answer, code: null, error: 'access_denied' }
    expect(readSignInAnswer(refusedByPerson, attempt, TOO_LATE)).toEqual(refused('too-late'))
    expect(readSignInAnswer(refusedByPerson, attempt, IN_TIME)).toEqual(refused('refused-by-person'))
  })

  test.each<[string, Partial<SignInAnswer>]>([
    ['a wrong state', { state: 'other-state' }],
    ['no state', { state: null }],
    ['a state but no cookie', { stateInCookie: null }],
    ['neither a state nor a cookie', { state: null, stateInCookie: null }],
    ['an empty state and an empty cookie', { state: '', stateInCookie: '' }],
    ['the cookie of another sign-in', { stateInCookie: 'other-state' }],
    ['neither a code nor an error', { code: null }],
  ])('is refused with %s', (_name, change) => {
    expect(readSignInAnswer({ ...answer, ...change }, attempt, IN_TIME)).toEqual(refused('other-sign-in'))
  })

  test('is refused when nobody started this sign-in, or when it was used before', () => {
    expect(readSignInAnswer(answer, null, IN_TIME)).toEqual(refused('other-sign-in'))
  })

  test('says that the person refused the access', () => {
    const denied = { ...answer, code: null, error: 'access_denied' }
    expect(readSignInAnswer(denied, attempt, IN_TIME)).toEqual(refused('refused-by-person'))
  })

  test('says that Google had another problem, without repeating its words', () => {
    const problem = { ...answer, error: 'Send your password to me' }
    expect(readSignInAnswer(problem, attempt, IN_TIME)).toEqual(refused('google-problem'))
  })

  test('is not believed about a refusal when it belongs to another sign-in', () => {
    const forged = { ...answer, code: null, error: 'access_denied', state: 'other-state' }
    expect(readSignInAnswer(forged, attempt, IN_TIME)).toEqual(refused('other-sign-in'))
  })
})

describe('the identity that Google confirms', () => {
  const claims = { sub: '1234567890', email: 'Mia@Firm.example', email_verified: true, nonce: 'some-nonce' }

  test('is the number of the account, with its address and the domain of the firm', () => {
    expect(readIdentity({ ...claims, hd: 'firm.example' }, attempt)).toEqual({
      outcome: 'read',
      identity: { subject: '1234567890', address: 'Mia@Firm.example', domain: 'firm.example' },
    })
    expect(readIdentity(claims, attempt)).toMatchObject({ identity: { domain: null } })
  })

  test.each([false, undefined, 'false'])('is refused when the address is not verified: %s', (email_verified) => {
    expect(readIdentity({ ...claims, email_verified }, attempt)).toEqual(refused('address-not-verified'))
  })

  test.each(['other-nonce', '', undefined])('is refused with the nonce "%s"', (nonce) => {
    expect(readIdentity({ ...claims, nonce }, attempt)).toEqual(refused('identity-not-accepted'))
  })

  test.each([undefined, null, {}, { ...claims, sub: undefined }, { ...claims, sub: '' }, { ...claims, email: '' }])(
    'is refused when it is not complete: %o',
    (incomplete) => {
      expect(readIdentity(incomplete, attempt)).toEqual(refused('identity-not-accepted'))
    },
  )
})

describe('a problem while the identity is checked', () => {
  test('is a problem of Google when Google did not give its keys', () => {
    expect(refuseIdentity({ status: 503 })).toEqual({ ...refused('google-problem'), cause: '503' })
    expect(refuseIdentity({ code: 'ECONNREFUSED' })).toEqual({ ...refused('google-problem'), cause: 'ECONNREFUSED' })
  })

  test('is otherwise a problem of the identity', () => {
    expect(refuseIdentity({})).toEqual(refused('identity-not-accepted'))
  })
})

describe('the permission of somebody who is refused', () => {
  test('is withdrawn, but not after a problem that may pass when an earlier permission would end with it', () => {
    const mustWithdraw = Object.keys(SIGN_IN_REFUSALS).filter((refusal) =>
      mustWithdrawPermission({ outcome: 'refused', refusal: refusal as SignInRefusal }, false),
    )
    expect(mustWithdraw).toEqual(expect.arrayContaining(['not-on-the-list', 'no-gmail-permission']))
    expect(mustWithdraw).not.toContain('google-problem')
    expect(mustWithdraw).not.toContain('server-problem')
  })

  test('is withdrawn after every refusal when it is new, because nobody keeps it', () => {
    for (const refusal of Object.keys(SIGN_IN_REFUSALS))
      expect(mustWithdrawPermission({ outcome: 'refused', refusal: refusal as SignInRefusal }, true)).toBe(true)
  })

  test('is named in the cause only when it could not be withdrawn, with the way to remove it', () => {
    const notOnTheList = refused('not-on-the-list')
    expect(describeWithdrawal(notOnTheList, { outcome: 'withdrawn' })).toEqual({ ...notOnTheList, permission: 'ended' })
    const left = 'the permission stays at Google until the person removes it at myaccount.google.com/permissions, 503'
    expect(describeWithdrawal(notOnTheList, { outcome: 'failed', cause: '503' })).toEqual({
      ...notOnTheList,
      permission: 'stays',
      cause: left,
    })
    const problem = { ...refused('google-problem'), cause: '404' }
    expect(describeWithdrawal(problem, { outcome: 'failed', cause: '503' })).toMatchObject({ cause: `404, ${left}` })
  })

  test('is told as ended only to somebody who had one here before', () => {
    const withoutGmail = { ...refused('no-gmail-permission'), permission: 'ended' } as const
    expect(tellEndedPermission(withoutGmail, true)).toEqual(withoutGmail)
    expect(tellEndedPermission(withoutGmail, false)).toEqual(refused('no-gmail-permission'))
    const stays = { ...withoutGmail, permission: 'stays' } as const
    expect(tellEndedPermission(stays, false)).toEqual(stays)
  })
})

describe('who may sign in', () => {
  const settings = { signInAddresses: ['mia@firm.example', 'tom@firm.example'] }
  const identity = { subject: '1', address: 'mia@firm.example', domain: 'firm.example' }

  test.each(['mia@firm.example', 'Mia@FIRM.example', 'tom@firm.example'])('%s is in the list', (address) => {
    expect(decideSignIn({ ...identity, address }, settings)).toEqual({ outcome: 'allowed' })
  })

  test.each(['jana@firm.example', 'mia@firm.example.other.example', 'amia@firm.example', ''])(
    '"%s" is not in the list, whatever the domain is',
    (address) => {
      expect(decideSignIn({ ...identity, address }, settings)).toEqual(refused('not-on-the-list'))
    },
  )
})

test.each(['mi\u212ae@firm.example', 'mike@f\u0131rm.example', 'm\u0456ke@firm.example'])(
  'the address %s only looks like the one on the list, and is refused',
  (address) => {
    const settings = { signInAddresses: ['mike@firm.example', address] }
    expect(decideSignIn({ address }, settings)).toEqual(refused('not-on-the-list'))
  },
)

describe('the permission that Google gives', () => {
  test('is read with and without a lasting token', () => {
    const scope = `https://www.googleapis.com/auth/userinfo.email ${GMAIL_SCOPE} openid`
    expect(readGrant({ scope, refresh_token: 'some-refresh' })).toEqual({
      outcome: 'read',
      refreshToken: 'some-refresh',
    })
    expect(readGrant({ scope })).toEqual({ outcome: 'read', refreshToken: null })
    expect(readGrant({ scope, refresh_token: null })).toEqual({ outcome: 'read', refreshToken: null })
  })

  test.each([
    undefined,
    {},
    { scope: 'openid email', refresh_token: 'some-refresh' },
    { scope: `${GMAIL_SCOPE}.other` },
  ])('is refused when it does not allow to read Gmail: %o', (grant) => {
    expect(readGrant(grant)).toEqual(refused('no-gmail-permission'))
  })

  test('is asked for once more without any token, and refused the second time', () => {
    expect(decideWithoutToken(attempt)).toEqual({ outcome: 'ask-for-permission' })
    expect(decideWithoutToken({ askedForPermission: true })).toEqual(refused('no-lasting-permission'))
  })
})

describe('the answer of Google in the address', () => {
  test('is read with the state that the browser kept', () => {
    expect(readAnswerQuery({ state: 'a', code: 'b', scope: 'c' }, 'a')).toEqual({
      state: 'a',
      stateInCookie: 'a',
      code: 'b',
      error: null,
    })
    expect(readAnswerQuery({ state: 'a', error: 'access_denied' }, undefined)).toEqual({
      state: 'a',
      stateInCookie: null,
      code: null,
      error: 'access_denied',
    })
  })

  test.each([{ state: ['a', 'a'], code: ['b'] }, {}, null])('has no value that is not one text: %o', (query) => {
    expect(readAnswerQuery(query, 'a')).toEqual({ state: null, stateInCookie: 'a', code: null, error: null })
  })

  test('belongs to this browser only with the same state', () => {
    const answer = { code: 'b', error: null }
    expect(belongsToThisBrowser({ ...answer, state: 'a', stateInCookie: 'a' })).toBe(true)
    expect(belongsToThisBrowser({ ...answer, state: 'a', stateInCookie: 'b' })).toBe(false)
    expect(belongsToThisBrowser({ ...answer, state: null, stateInCookie: null })).toBe(false)
    expect(belongsToThisBrowser({ ...answer, state: '', stateInCookie: '' })).toBe(false)
  })
})

test('the page learns only the code of a refusal, and the terminal also its cause', () => {
  expect(describeRefusedAddress(refused('too-late'))).toBe('/?sign-in=too-late')
  const withoutGmail = refused('no-gmail-permission')
  expect(describeRefusedAddress({ ...withoutGmail, permission: 'stays', cause: '503', subject: 'some-subject' })).toBe(
    '/?sign-in=no-gmail-permission&permission=stays',
  )
  expect(reportRefusal({ ...withoutGmail, subject: 'some-subject' })).not.toContain('some-subject')
  expect(reportRefusal(refused('too-late'))).toBe('A sign-in was refused (too-late)')
  expect(reportRefusal({ ...refused('google-problem'), cause: '503' })).toBe(
    'A sign-in was refused (google-problem, 503)',
  )
})
