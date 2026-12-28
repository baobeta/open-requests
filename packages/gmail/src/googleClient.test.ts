import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { OAuth2Client } from 'google-auth-library'
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { GMAIL_READ_ONLY_SCOPE } from '@open-requests/core/gmailSignIn'
import { createGmailReader, createSignIn, decodeBody, readGoogleProblem } from './googleClient.ts'

const client = { clientId: 'some-id', clientSecret: 'some-secret' }

type Answer = { status: number; body: unknown }
type Asked = {
  path: string
  query: Record<string, string>
  form: Record<string, string>
  authorization: string | undefined
}

let google: Server
let address = ''
let asked: Asked[] = []
let answers: Record<string, Answer> = {}

beforeEach(async () => {
  asked = []
  answers = { '/token': { status: 200, body: { access_token: 'some-access', expires_in: 3600 } } }
  google = createServer(async (request, response) => {
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk as Buffer)
    const { pathname, searchParams } = new URL(request.url ?? '/', address)
    asked.push({
      path: pathname,
      query: Object.fromEntries(searchParams),
      form: Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString())),
      authorization: request.headers.authorization,
    })
    const { status, body } = answers[pathname] ?? { status: 404, body: {} }
    response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
  }).listen(0, '127.0.0.1')
  await once(google, 'listening')
  address = `http://127.0.0.1:${(google.address() as AddressInfo).port}`
})

afterEach(() => {
  google.closeAllConnections()
  google.close()
})

const endpoints = () => ({ oauth2TokenUrl: `${address}/token` })
const createReader = () => createGmailReader(client, 'some-refresh', { endpoints: endpoints(), rootUrl: `${address}/` })

test('the address for the sign-in asks only for read access, with a lasting sign-in and a fresh proof', async () => {
  const signIn = createSignIn(client)
  const start = await signIn.start('http://127.0.0.1:5000', 'some-state')
  const query = Object.fromEntries(new URL(start.address).searchParams)
  expect(start.address).toMatch(/^https:\/\/accounts\.google\.com\//)
  expect(query).toEqual({
    access_type: 'offline',
    client_id: 'some-id',
    code_challenge: expect.stringMatching(/^[\w-]{43}$/),
    code_challenge_method: 'S256',
    prompt: 'consent',
    redirect_uri: 'http://127.0.0.1:5000',
    response_type: 'code',
    scope: GMAIL_READ_ONLY_SCOPE,
    state: 'some-state',
  })
})

test('refuses to start a sign-in that would go without a proof', async () => {
  const withoutProof = vi
    .spyOn(OAuth2Client.prototype, 'generateCodeVerifierAsync')
    .mockResolvedValue({ codeVerifier: 'some-verifier' })
  await expect(createSignIn(client).start('http://127.0.0.1:5000', 'some-state')).rejects.toThrow('proof')
  withoutProof.mockRestore()
})

test('exchanges the code together with the proof', async () => {
  const signIn = createSignIn(client, { endpoints: endpoints() })
  const { exchangeCode } = await signIn.start('http://127.0.0.1:5000', 'some-state')
  expect(await exchangeCode('some-code')).toMatchObject({ access_token: 'some-access' })
  expect(asked[0]?.form).toEqual({
    client_id: 'some-id',
    client_secret: 'some-secret',
    code: 'some-code',
    code_verifier: expect.stringMatching(/^[\w.~-]{43,128}$/),
    grant_type: 'authorization_code',
    redirect_uri: 'http://127.0.0.1:5000',
  })
})

test('reads the profile, a page of threads and one whole thread with the saved sign-in', async () => {
  answers['/gmail/v1/users/me/profile'] = { status: 200, body: { emailAddress: 'mia@mail.example' } }
  answers['/gmail/v1/users/me/threads'] = { status: 200, body: { threads: [{ id: 't1' }] } }
  answers['/gmail/v1/users/me/threads/t1'] = { status: 200, body: { id: 't1', messages: [] } }
  const gmail = createReader()
  expect(await gmail.readProfile()).toEqual({ emailAddress: 'mia@mail.example' })
  expect(await gmail.listThreads({ query: 'newer_than:30d', limit: 50, pageToken: 'next' })).toEqual({
    threads: [{ id: 't1' }],
  })
  expect(await gmail.readThread('t1')).toEqual({ id: 't1', messages: [] })
  expect(asked.map(({ path }) => path).filter((path) => path === '/token')).toHaveLength(1)
  expect(asked[0]?.form).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'some-refresh' })
  expect(asked[2]?.query).toEqual({ q: 'newer_than:30d', maxResults: '50', pageToken: 'next' })
  expect(asked[3]).toMatchObject({ query: { format: 'full' }, authorization: 'Bearer some-access' })
})

test('an ended sign-in becomes a problem without the token in it', async () => {
  answers['/token'] = { status: 400, body: { error: 'invalid_grant', error_description: 'Token has been revoked.' } }
  const error = await createReader()
    .readProfile()
    .catch((reason: unknown) => reason)
  const problem = readGoogleProblem(error)
  expect(problem).toMatchObject({ status: 400, answer: { error: 'invalid_grant' } })
  expect(JSON.stringify(problem)).not.toContain('some-refresh')
})

test('decodes the text of an email', () => {
  const encode = (text: string, encoding: BufferEncoding) => Buffer.from(text, encoding).toString('base64url')
  expect(decodeBody(encode('Grüße für 5 €? ~~~', 'utf8'))).toBe('Grüße für 5 €? ~~~')
  expect(decodeBody(encode('Grüße', 'latin1'))).toBe('Grüße')
})
