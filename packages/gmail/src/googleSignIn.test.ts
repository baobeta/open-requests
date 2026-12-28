import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import { markColleagues } from '@open-requests/core/colleagues'
import { convertGmailThreads } from '@open-requests/core/gmailThread'
import { mustWaitForGoogle, needsNewSignIn } from '@open-requests/core/googleProblem'
import { OAuth2Client } from 'google-auth-library'
import { startFakeGoogle, type FakeGoogle } from './fakeGoogle.ts'
import {
  createGmailReader,
  createGoogleSignIn,
  decodeBody,
  readGoogleProblem,
  type GoogleSignIn,
  type StartedGoogleSignIn,
} from './googleClient.ts'

const PUBLIC_ADDRESS = 'http://127.0.0.1:4310'
const SECONDS_PER_HOUR = 3600
const client = { clientId: 'some-id', clientSecret: 'some-secret' }
const { anna, tom } = inventedPeople
const mia = { name: 'Mia Berg', address: 'mia@mail.example', isOwn: true }
const { thread: visit } = makeCase('visit', 'answered', 'Visit "north"', [
  { day: '2026-11-02', from: anna, to: [mia], cc: [tom], body: 'When is the visit?\nIt’s 23,000 €' },
  { day: '2026-11-03', from: mia, to: [anna], body: 'On Monday.' },
])
const { thread: fence } = makeCase('fence', 'direct', 'Fence', [
  { day: '2026-11-02', from: anna, to: [mia], body: 'What does the fence cost?' },
])
const account = { subject: '1234567890', address: mia.address, threads: [visit, fence] }

let google: FakeGoogle
let signIn: GoogleSignIn

beforeEach(async () => {
  google = await startFakeGoogle(client, account)
  signIn = createGoogleSignIn({ client, publicAddress: PUBLIC_ADDRESS }, google.addresses)
})

afterEach(() => google.close())

const visitGoogle = async (address: string): Promise<URL> => {
  const { headers } = await fetch(address, { redirect: 'manual' })
  return new URL(headers.get('location') ?? '')
}

const finishSignIn = async (started: StartedGoogleSignIn) => {
  const returned = await visitGoogle(started.address)
  return signIn.finish(returned.searchParams.get('code') ?? '', started)
}

const signInCompletely = async (asksForPermission = false) => finishSignIn(await signIn.start(asksForPermission))

const readRefreshToken = async (): Promise<string> => {
  const finished = await signInCompletely()
  if (finished.outcome === 'refused' || finished.grant.outcome === 'refused') throw new Error('Not signed in')
  return finished.grant.refreshToken ?? ''
}

describe('the address of the sign-in at Google', () => {
  test('asks for the identity and for read access to Gmail, with a proof', async () => {
    const started = await signIn.start(false)
    const query = Object.fromEntries(new URL(started.address).searchParams)
    expect(query).toEqual({
      access_type: 'offline',
      client_id: 'some-id',
      code_challenge: expect.stringMatching(/^[\w-]{43}$/),
      code_challenge_method: 'S256',
      nonce: started.nonce,
      redirect_uri: `${PUBLIC_ADDRESS}/api/sign-in/answer`,
      response_type: 'code',
      scope: 'openid email https://www.googleapis.com/auth/gmail.readonly',
      state: started.state,
    })
    expect(started.address).not.toContain(started.codeVerifier)
  })

  test('asks for the permission screen only when it must', async () => {
    expect(new URL((await signIn.start(true)).address).searchParams.get('prompt')).toBe('consent')
  })

  test('has a new state, nonce and proof each time, each with at least 128 random bits', async () => {
    const [first, second] = [await signIn.start(false), await signIn.start(false)]
    for (const secret of ['state', 'nonce', 'codeVerifier'] as const) {
      expect(first[secret]).not.toBe(second[secret])
      expect(first[secret]).toMatch(/^[\w~-]{43,128}$/)
    }
    expect(first.state).not.toBe(first.nonce)
  })

  test('is the real one of Google when nobody gives another one', async () => {
    const { address } = await createGoogleSignIn({ client, publicAddress: PUBLIC_ADDRESS }).start(false)
    expect(address).toMatch(/^https:\/\/accounts\.google\.com\//)
  })

  test('is not made without a proof', async () => {
    const withoutProof = vi
      .spyOn(OAuth2Client.prototype, 'generateCodeVerifierAsync')
      .mockResolvedValue({ codeVerifier: 'some-verifier' })
    await expect(signIn.start(false)).rejects.toThrow('proof')
    withoutProof.mockRestore()
  })
})

describe('a finished sign-in', () => {
  test('returns the checked identity and a lasting permission, and nothing else', async () => {
    expect(await signInCompletely()).toEqual({
      outcome: 'finished',
      identity: { subject: '1234567890', address: 'mia@mail.example', domain: null },
      grant: { outcome: 'read', refreshToken: expect.stringMatching(/.{20,}/) },
    })
  })

  test('has no new lasting permission the second time, unless the permission screen is asked for', async () => {
    await signInCompletely()
    expect(await signInCompletely()).toMatchObject({ grant: { outcome: 'read', refreshToken: null } })
    expect(await signInCompletely(true)).toMatchObject({ grant: { refreshToken: expect.any(String) } })
  })

  test('says that the person did not allow Gmail', async () => {
    google.behavior.givenScopes = ['openid', 'email']
    expect(await signInCompletely()).toMatchObject({
      outcome: 'finished',
      grant: { outcome: 'refused', refusal: 'no-gmail-permission' },
    })
  })

  test('gets the keys of Google only once', async () => {
    await signInCompletely()
    await signInCompletely()
    expect(google.requests.filter(({ path }) => path === '/certificates')).toHaveLength(1)
  })
})

const changeContent = (token: string): string => {
  const [head = '', content = '', signature = ''] = token.split('.')
  const claims = JSON.parse(Buffer.from(content, 'base64url').toString()) as object
  const changed = Buffer.from(JSON.stringify({ ...claims, email: 'eve@evil.example' })).toString('base64url')
  return [head, changed, signature].join('.')
}

const changeHead = (token: string, change: object): string => {
  const [, content = ''] = token.split('.')
  return [Buffer.from(JSON.stringify(change)).toString('base64url'), content, ''].join('.')
}

describe('an identity token is refused, and the refusal names nothing from it,', () => {
  const now = Math.floor(Date.now() / 1000)
  const NOT_ACCEPTED = { outcome: 'refused', refusal: 'identity-not-accepted' }
  const NOT_VERIFIED = { outcome: 'refused', refusal: 'address-not-verified' }

  test.each([
    ['for another program', { aud: 'other-id' }, NOT_ACCEPTED],
    ['from another issuer', { iss: 'https://evil.example' }, NOT_ACCEPTED],
    ['after its time', { iat: now - 2 * SECONDS_PER_HOUR, exp: now - SECONDS_PER_HOUR }, NOT_ACCEPTED],
    ['of another sign-in', { nonce: 'other-nonce' }, NOT_ACCEPTED],
    ['with an address that is not verified', { email_verified: false }, NOT_VERIFIED],
  ])('%s', async (_name, changedClaims, refusal) => {
    google.behavior.changedClaims = changedClaims
    expect(await signInCompletely()).toEqual(refusal)
  })

  test.each([
    ['with a changed content', changeContent],
    ['with a key that Google does not have', (token: string) => changeHead(token, { alg: 'RS256', kid: 'other-key' })],
    ['without a signature', (token: string) => changeHead(token, { alg: 'none' })],
    ['that is no token', () => 'mia@mail.example'],
    ['that is empty', () => ''],
  ])('%s', async (_name, changeIdentityToken) => {
    google.behavior.changeIdentityToken = changeIdentityToken
    expect(await signInCompletely()).toEqual(NOT_ACCEPTED)
  })
})

describe('a sign-in that Google does not finish', () => {
  test('has the status and the code of Google, and nothing that is secret', async () => {
    const started = await signIn.start(false)
    const refused = await signIn.finish('some-secret-code', started)
    expect(refused).toEqual({ outcome: 'refused', refusal: 'google-problem', cause: '400 invalid_grant' })
  })

  test('is refused when the code is used with the proof of another sign-in', async () => {
    const returned = await visitGoogle((await signIn.start(false)).address)
    const other = await signIn.start(false)
    expect(await signIn.finish(returned.searchParams.get('code') ?? '', other)).toMatchObject({
      refusal: 'google-problem',
    })
  })

  test('says that the client is wrong', async () => {
    google.behavior.answers['/token'] = { status: 401, body: { error: 'invalid_client' } }
    expect(await signInCompletely()).toMatchObject({ cause: '401 invalid_client' })
  })

  test('says when the keys of Google cannot be read', async () => {
    google.behavior.answers['/certificates'] = { status: 404, body: {} }
    expect(await signInCompletely()).toEqual({ outcome: 'refused', refusal: 'google-problem', cause: '404' })
  })
})

describe('the permission of a person', () => {
  test('is withdrawn with a POST, and then the token does not work any more', async () => {
    const refreshToken = await readRefreshToken()
    expect(await signIn.revokeAccess(refreshToken)).toEqual({ outcome: 'withdrawn' })
    expect(google.requests.at(-1)).toMatchObject({ method: 'POST', path: '/revoke' })
    const reader = createGmailReader(client, refreshToken, google.addresses)
    const problem = readGoogleProblem(await reader.readProfile().catch((error: unknown) => error))
    expect([needsNewSignIn(problem), mustWaitForGoogle(problem)]).toEqual([true, false])
  })

  test('counts as withdrawn when Google does not know it any more', async () => {
    expect(await signIn.revokeAccess('some-old-token')).toEqual({ outcome: 'withdrawn' })
  })

  test('is not withdrawn when Google has a problem, and the cause does not name the token', async () => {
    google.behavior.answers['/revoke'] = { status: 404, body: 'some-refresh' }
    expect(await signIn.revokeAccess('some-refresh')).toEqual({ outcome: 'failed', cause: '404' })
  })

  test('is not lost when Google only asks for a pause', async () => {
    const reader = createGmailReader(client, await readRefreshToken(), google.addresses)
    google.behavior.answers['/gmail/v1/users/me/profile'] = {
      status: 403,
      body: { error: { errors: [{ reason: 'rateLimitExceeded' }] } },
    }
    const problem = readGoogleProblem(await reader.readProfile().catch((error: unknown) => error))
    expect([needsNewSignIn(problem), mustWaitForGoogle(problem)]).toEqual([false, true])
  })
})

test('the invented mailbox at the fake Google has the threads that it was given', async () => {
  const reader = createGmailReader(client, await readRefreshToken(), google.addresses)
  expect(await reader.readProfile()).toEqual({ emailAddress: 'mia@mail.example' })
  const firstPage = await reader.listThreads({ query: 'label:"Clients"', limit: 1, pageToken: undefined })
  expect(firstPage).toEqual({ threads: [{ id: 'visit' }], nextPageToken: '1' })
  expect(await reader.listThreads({ query: 'label:"Clients"', limit: 1, pageToken: '1' })).toEqual({
    threads: [{ id: 'fence' }],
  })
  const read = [await reader.readThread('visit'), await reader.readThread('fence')]
  const asGmailKnowsThem = markColleagues([visit, fence], null).map(({ id, emails }) => ({
    id,
    emails: emails.map((email) => ({ ...email, sentAt: new Date(email.sentAt).toISOString() })),
  }))
  expect(convertGmailThreads(read, { ownAddress: account.address, decodeBody })).toEqual({
    outcome: 'converted',
    threads: asGmailKnowsThem,
    withoutTextCount: 0,
  })
})
