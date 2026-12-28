import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { createGmailReader, decodeBody, readGoogleProblem } from './googleClient.ts'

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

test('reads the labels and the changes since a place in the history, as many at once as Gmail allows', async () => {
  answers['/gmail/v1/users/me/labels'] = { status: 200, body: { labels: [] } }
  answers['/gmail/v1/users/me/history'] = { status: 200, body: { historyId: '1005' } }
  const gmail = createReader()
  expect(await gmail.listLabels()).toEqual({ labels: [] })
  expect(await gmail.listHistory({ startHistoryId: '1000', pageToken: undefined })).toEqual({ historyId: '1005' })
  await gmail.listHistory({ startHistoryId: '1000', pageToken: 'next' })
  expect(asked[2]?.query).toEqual({ startHistoryId: '1000', maxResults: '500' })
  expect(asked[3]?.query).toEqual({ startHistoryId: '1000', maxResults: '500', pageToken: 'next' })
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
