import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { GMAIL_READ_ONLY_SCOPE, writeSavedToken } from '@open-requests/core/gmailSignIn'
import { connectGmail, fetchGmail, type ConnectParts, type FetchParts } from './gmailConnection.ts'
import type { GmailReader, SignIn } from './googleClient.ts'
import { writeMailFile } from '@open-requests/files/mailFiles'
import { openInMemoryDatabase } from '@open-requests/store/openDatabase'
import { createStore } from '@open-requests/store/postgresStore'

const environment = { GOOGLE_CLIENT_ID: 'some-id', GOOGLE_CLIENT_SECRET: 'some-secret' }
const grant = { refresh_token: 'some-refresh', access_token: 'some-access', scope: GMAIL_READ_ONLY_SCOPE }
const googleError = (status: number, data: unknown) =>
  Object.assign(new Error('some-refresh'), { status, response: { data } })
const failed = (words: string) => ({ outcome: 'failed', reason: expect.stringContaining(words) })

const database = openInMemoryDatabase()
afterAll(() => database.close())

let directory = ''
let store = createStore(database, '')
let tokenFile = ''
let lastFetchFile = ''
let said: string[] = []

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'open-requests-gmail-'))
  tokenFile = join(directory, 'mail', 'gmail-token.json')
  lastFetchFile = join(directory, 'mail', 'last-fetch.json')
  store = createStore(database, directory)
  said = []
})

afterEach(() => rm(directory, { recursive: true, force: true }))

const say = (text: string): void => {
  said.push(text)
}

const signInThat = (query: string, exchangeCode = vi.fn(async (): Promise<unknown> => grant)) => {
  const start: SignIn['start'] = async (redirectAddress, state) => ({
    address: `${redirectAddress}/?${query.replace('STATE', state)}`,
    exchangeCode,
  })
  return { exchangeCode, createSignIn: () => ({ start }) }
}

const connect = (change: Partial<ConnectParts>) => {
  const openAddress = (text: string): void => {
    say(text)
    const address = /http:\S+/.exec(text)?.[0]
    if (address) void fetch(address).then((response) => response.text())
  }
  return connectGmail({
    environment,
    createSignIn: signInThat('code=some-code&state=STATE').createSignIn,
    tokenFile,
    longestWait: 10_000,
    say: openAddress,
    ...change,
  })
}

test('connecting saves the sign-in and never shows it', async () => {
  const { exchangeCode, createSignIn } = signInThat('code=some-code&state=STATE')
  const result = await connect({ createSignIn })
  expect(result).toEqual({ outcome: 'done', text: expect.stringContaining('Connected to Gmail') })
  expect(exchangeCode).toHaveBeenCalledWith('some-code')
  expect(JSON.parse(await readFile(tokenFile, 'utf8'))).toEqual({ refreshToken: 'some-refresh' })
  expect(JSON.stringify([said, result])).not.toMatch(/some-refresh|some-access|some-secret/)
})

test.each([
  ['a missing setting', { environment: {} }, 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are missing'],
  ['a refusal', signInThat('error=access_denied&state=STATE'), 'refused'],
  ['a wrong state', signInThat('code=some-code&state=other'), 'does not belong'],
  ['nobody at the browser', { longestWait: 20, say: () => {} }, 'Nobody finished the sign-in'],
  [
    'a wrong client',
    signInThat(
      'code=c&state=STATE',
      vi.fn(async () => Promise.reject(googleError(401, { error: 'invalid_client' }))),
    ),
    'GOOGLE_CLIENT_ID',
  ],
  [
    'no permission to read',
    signInThat(
      'code=c&state=STATE',
      vi.fn(async () => ({ ...grant, scope: '' })),
    ),
    'no permission',
  ],
])('connecting ends with one sentence and saves nothing after %s', async (_name, change, words) => {
  expect(await connect(change)).toEqual(failed(words))
  await expect(readFile(tokenFile, 'utf8')).rejects.toThrow()
})

const encode = (text: string): string => Buffer.from(text).toString('base64url')

const gmailThread = (id: string, body = 'When is the visit?') => ({
  id,
  messages: [
    {
      id: `${id}-1`,
      internalDate: '1793610000000',
      labelIds: ['INBOX'],
      payload: {
        mimeType: 'text/plain',
        headers: [
          { name: 'From', value: 'Anna Roth <anna@client.example>' },
          { name: 'To', value: 'mia@mail.example' },
          { name: 'Subject', value: 'Visit' },
        ],
        body: { data: encode(body) },
      },
    },
  ],
})

const reader = (change: Partial<GmailReader> = {}): GmailReader => ({
  readProfile: async () => ({ emailAddress: 'mia@mail.example' }),
  listThreads: async () => ({ threads: [{ id: 't1' }, { id: 't2' }] }),
  readThread: async (id) => gmailThread(id),
  ...change,
})

const fetchWith = (gmail: Partial<GmailReader>, change: Partial<FetchParts> = {}) =>
  fetchGmail({
    environment,
    options: {},
    createReader: () => reader(gmail),
    tokenFile,
    store,
    lastFetchFile,
    readNow: () => new Date('2026-11-12T09:00:00Z'),
    pause: async () => {},
    say,
    ...change,
  })

test('fetching saves the threads and tells only counts', async () => {
  await writeMailFile(tokenFile, writeSavedToken('some-refresh'))
  const createReader = vi.fn(() =>
    reader({ readThread: async (id) => gmailThread(id, id === 't2' ? '> Old' : undefined) }),
  )
  const result = await fetchWith({}, { createReader })
  expect(createReader).toHaveBeenCalledWith({ clientId: 'some-id', clientSecret: 'some-secret' }, 'some-refresh')
  expect(result).toEqual({ outcome: 'done', text: 'Fetched 1 thread, 1 email. 1 email had no readable text.' })
  expect(said).toEqual([])
  expect(JSON.parse(await readFile(lastFetchFile, 'utf8'))).toEqual({
    fetchedAt: '2026-11-12T09:00:00.000Z',
    ownAddress: 'mia@mail.example',
    query: 'newer_than:30d',
    threadIds: ['t1'],
  })
  expect(await store.readThreads()).toMatchObject({
    outcome: 'read',
    threads: [
      {
        thread: { id: 't1', emails: [{ body: 'When is the visit?', to: [{ isOwn: true }] }] },
        fetchedAt: '2026-11-12T09:00:00.000Z',
      },
    ],
  })
})

test('fetching reads further pages until the limit is reached, and says that more threads match', async () => {
  await writeMailFile(tokenFile, writeSavedToken('some-refresh'))
  const listThreads = vi
    .fn<GmailReader['listThreads']>()
    .mockResolvedValueOnce({ threads: [{ id: 'a' }, { id: 'b' }], nextPageToken: 'second' })
    .mockResolvedValueOnce({ threads: [{ id: 'c' }], nextPageToken: 'third' })
  const result = await fetchWith({ listThreads }, { options: { query: 'from:client.example', limit: '3' } })
  expect(listThreads.mock.calls).toEqual([
    [{ query: 'from:client.example', limit: 3, pageToken: undefined }],
    [{ query: 'from:client.example', limit: 1, pageToken: 'second' }],
  ])
  expect(result).toEqual({
    outcome: 'done',
    text: expect.stringMatching(/^Fetched 3 threads, 3 emails\. More threads match/),
  })
})

test('fetching one label asks Gmail for it and saves its name', async () => {
  await writeMailFile(tokenFile, writeSavedToken('some-refresh'))
  const listThreads = vi.fn<GmailReader['listThreads']>(async () => ({ threads: [{ id: 'a' }] }))
  const result = await fetchWith({ listThreads }, { options: { label: 'Clients' } })
  const query = 'label:"Clients" newer_than:30d'
  expect(listThreads).toHaveBeenCalledWith({ query, limit: 50, pageToken: undefined })
  expect(JSON.parse(await readFile(lastFetchFile, 'utf8'))).toMatchObject({ label: 'Clients', query })
  expect(result).toEqual({ outcome: 'done', text: 'Fetched 1 thread, 1 email.' })
})

test('fetching waits when Google limits the speed, and then reads the rest', async () => {
  await writeMailFile(tokenFile, writeSavedToken('some-refresh'))
  const tooFast = googleError(403, { error: { errors: [{ reason: 'userRateLimitExceeded' }] } })
  const readThread = vi.fn<GmailReader['readThread']>(async (id) => gmailThread(id)).mockRejectedValueOnce(tooFast)
  const pause = vi.fn(async () => {})
  expect(await fetchWith({ readThread }, { pause })).toMatchObject({
    outcome: 'done',
    text: 'Fetched 2 threads, 2 emails.',
  })
  expect(pause).toHaveBeenCalledExactlyOnceWith(60_000)
  expect(said).toEqual([expect.stringContaining('Waiting 1 minute')])
})

test('fetching gives up when Google still limits the speed after three pauses', async () => {
  await writeMailFile(tokenFile, writeSavedToken('some-refresh'))
  const pause = vi.fn(async () => {})
  const readThread = async () => Promise.reject(googleError(429, {}))
  expect(await fetchWith({ readThread }, { pause })).toEqual(failed('smaller --limit'))
  expect(pause).toHaveBeenCalledTimes(3)
})

test('fetching without a sign-in asks to connect first', async () => {
  expect(await fetchWith({})).toEqual(failed('vp run gmail-connect'))
})

test.each([
  [
    'an ended sign-in',
    { readProfile: async () => Promise.reject(googleError(400, { error: 'invalid_grant' })) },
    'vp run gmail-connect',
  ],
  ['an unknown profile', { readProfile: async () => ({}) }, 'does not know'],
  ['an unknown list', { listThreads: async () => ({ threads: 'none' }) }, 'does not know'],
  ['an unknown thread', { readThread: async () => 'thread' }, 'does not know'],
])('fetching ends with one sentence and keeps the old emails after %s', async (_name, gmail, words) => {
  await writeMailFile(tokenFile, writeSavedToken('some-refresh'))
  await writeMailFile(lastFetchFile, 'old')
  const result = await fetchWith(gmail)
  expect(result).toEqual(failed(words))
  expect(JSON.stringify(result)).not.toContain('some-refresh')
  expect(await readFile(lastFetchFile, 'utf8')).toBe('old')
  expect(await store.readThreads()).toEqual({ outcome: 'read', threads: [] })
})

test('fetching keeps the old emails when the database cannot save the new ones', async () => {
  await writeMailFile(tokenFile, writeSavedToken('some-refresh'))
  await writeMailFile(lastFetchFile, 'old')
  const failure = { outcome: 'failed', reason: 'The database could not be opened (ENOSPC)' } as const
  expect(await fetchWith({}, { store: { saveThreads: async () => failure } })).toEqual(failure)
  expect(await readFile(lastFetchFile, 'utf8')).toBe('old')
})
