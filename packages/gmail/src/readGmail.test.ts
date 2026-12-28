import { setTimeout as wait } from 'node:timers/promises'
import { expect, test, vi } from 'vite-plus/test'
import type { FetchWish } from '@open-requests/core/gmailFetch'
import type { GmailReader } from './googleClient.ts'
import { readGmail, type Waiting } from './readGmail.ts'

const ONE_MINUTE_IN_MILLISECONDS = 60_000
const wish: FetchWish = { query: 'label:"Clients" newer_than:30d', label: 'Clients', limit: 50 }

const googleError = (status: number, data: unknown) =>
  Object.assign(new Error('some-refresh'), { status, response: { data } })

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
        body: { data: Buffer.from(body).toString('base64url') },
      },
    },
  ],
})

const readWith = (
  change: Partial<GmailReader>,
  {
    limit = wish.limit,
    pause = vi.fn(async () => {}),
    signal = new AbortController().signal,
  }: Partial<Waiting> & { limit?: number } = {},
) =>
  readGmail(
    {
      readProfile: async () => ({ emailAddress: 'mia@mail.example', historyId: '1000' }),
      listHistory: async () => ({ historyId: '1000' }),
      listThreads: async () => ({ threads: [{ id: 't1' }, { id: 't2' }] }),
      readThread: async (id) => gmailThread(id),
      ...change,
    },
    { ...wish, limit },
    { pause, signal },
  )

test('reads the threads, knows whose mailbox it is, and leaves out threads without a readable text', async () => {
  const read = await readWith({ readThread: async (id) => gmailThread(id, id === 't2' ? '> Old' : undefined) })
  expect(read).toMatchObject({
    outcome: 'read',
    ownAddress: 'mia@mail.example',
    threads: [{ id: 't1', emails: [{ body: 'When is the visit?', to: [{ isOwn: true }] }] }],
    withoutTextCount: 1,
    leftOutCount: 0,
    hasMore: false,
    historyId: '1000',
    threadIds: ['t1'],
    leftOutIds: [],
    withoutTextOf: { t2: 1 },
  })
})

test('works without the place in the history, so the next fetch reads everything again', async () => {
  const read = await readWith({
    readProfile: async () => ({ emailAddress: 'mia@mail.example' }),
  })
  expect(read).toMatchObject({ outcome: 'read', historyId: null, threadIds: ['t1', 't2'] })
})

test('notes where Gmail was before it reads the list, so a change in between is found by the next check', async () => {
  const asked: string[] = []
  await readWith({
    readProfile: async () => {
      asked.push('profile')
      return { emailAddress: 'mia@mail.example', historyId: '1000' }
    },
    listThreads: async () => {
      asked.push('list')
      return {}
    },
  })
  expect(asked).toEqual(['profile', 'list'])
})

test('reads further pages until the limit is reached, and says that more threads match', async () => {
  const listThreads = vi
    .fn<GmailReader['listThreads']>()
    .mockResolvedValueOnce({ threads: [{ id: 'a' }, { id: 'b' }], nextPageToken: 'second' })
    .mockResolvedValueOnce({ threads: [{ id: 'c' }], nextPageToken: 'third' })
  const read = await readWith({ listThreads }, { limit: 3 })
  expect(listThreads.mock.calls).toEqual([
    [{ query: wish.query, limit: 3, pageToken: undefined }],
    [{ query: wish.query, limit: 1, pageToken: 'second' }],
  ])
  expect(read).toMatchObject({ threads: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], hasMore: true })
})

test('leaves out a thread that is gone since the list was made, and one in an unknown form, and counts them', async () => {
  const listThreads = async () => ({ threads: ['t1', 'gone', 'odd', 't2'].map((id) => ({ id })) })
  const readThread = async (id: string) => {
    if (id === 'gone') throw googleError(404, { error: { errors: [{ reason: 'notFound' }] } })
    return id === 'odd' ? 'thread' : gmailThread(id)
  }
  expect(await readWith({ listThreads, readThread })).toMatchObject({
    outcome: 'read',
    threads: [{ id: 't1' }, { id: 't2' }],
    leftOutCount: 2,
    leftOutIds: ['gone', 'odd'],
  })
})

test('fails when every thread is gone, so an empty mailbox never replaces the emails from before', async () => {
  const readThread = async () => Promise.reject(googleError(404, { error: { errors: [{ reason: 'notFound' }] } }))
  expect(await readWith({ readThread })).toEqual({ outcome: 'failed', reason: expect.stringContaining('gone') })
  expect(await readWith({ listThreads: async () => ({}), readThread })).toMatchObject({ outcome: 'read', threads: [] })
})

test('does not take another problem of one thread for a thread that is gone', async () => {
  const readThread = async (id: string) => (id === 't2' ? Promise.reject(googleError(500, {})) : gmailThread(id))
  expect(await readWith({ readThread })).toMatchObject({ outcome: 'refused', problem: { status: 500 } })
})

test('waits when Google limits the speed, and then reads the rest', async () => {
  const tooFast = googleError(403, { error: { errors: [{ reason: 'userRateLimitExceeded' }] } })
  const readThread = vi.fn<GmailReader['readThread']>(async (id) => gmailThread(id)).mockRejectedValueOnce(tooFast)
  const pause = vi.fn(async () => {})
  expect(await readWith({ readThread }, { pause })).toMatchObject({ threads: [{ id: 't1' }, { id: 't2' }] })
  expect(pause).toHaveBeenCalledExactlyOnceWith(ONE_MINUTE_IN_MILLISECONDS, expect.any(AbortSignal))
})

test('gives up when Google still limits the speed after three pauses', async () => {
  const pause = vi.fn(async () => {})
  const readThread = async () => Promise.reject(googleError(429, {}))
  expect(await readWith({ readThread }, { pause })).toMatchObject({ outcome: 'refused', problem: { status: 429 } })
  expect(pause).toHaveBeenCalledTimes(3)
})

test('reads no further group of threads after somebody stopped it', async () => {
  const stopping = new AbortController()
  const listThreads = async () => ({ threads: Array.from({ length: 12 }, (_, index) => ({ id: `t${index}` })) })
  const readThread = vi.fn<GmailReader['readThread']>(async (id) => {
    stopping.abort()
    return gmailThread(id)
  })
  expect(await readWith({ listThreads, readThread }, { signal: stopping.signal })).toEqual({ outcome: 'stopped' })
  expect(readThread).toHaveBeenCalledTimes(5)
})

test('does not ask again after a pause when somebody stopped it in the meantime', async () => {
  const stopping = new AbortController()
  const readProfile = vi.fn(async () => Promise.reject(googleError(429, {})))
  const pause = vi.fn(async () => stopping.abort())
  expect(await readWith({ readProfile }, { pause, signal: stopping.signal })).toEqual({ outcome: 'stopped' })
  expect(readProfile).toHaveBeenCalledTimes(1)
})

test('ends at once when somebody stops it during a pause', async () => {
  const stopping = new AbortController()
  const readProfile = () => Promise.reject(googleError(429, {}))
  const pause: Waiting['pause'] = (milliseconds, signal) => {
    setTimeout(() => stopping.abort(), 1)
    return wait(milliseconds, undefined, { signal })
  }
  expect(await readWith({ readProfile }, { pause, signal: stopping.signal })).toEqual({ outcome: 'stopped' })
})

test('ends at once when somebody stops it while Google does not answer', async () => {
  const stopping = new AbortController()
  const readProfile = () => {
    setTimeout(() => stopping.abort(), 1)
    return new Promise<never>(() => {})
  }
  expect(await readWith({ readProfile }, { signal: stopping.signal })).toEqual({ outcome: 'stopped' })
})

test('does not hide a pause that fails for another reason', async () => {
  const readProfile = () => Promise.reject(googleError(429, {}))
  await expect(readWith({ readProfile }, { pause: () => Promise.reject(new Error('No timer')) })).rejects.toThrow(
    'No timer',
  )
})

test('reads a thread once that Gmail lists on two pages, because it moved while the pages were read', async () => {
  const pages = [
    { threads: [{ id: 't1' }, { id: 't2' }], nextPageToken: 'second' },
    { threads: [{ id: 't2' }, { id: 't3' }] },
  ]
  const readThread = vi.fn(async (id: string) => gmailThread(id))
  const read = await readWith({ listThreads: async () => pages.shift(), readThread })
  expect(read).toMatchObject({ threads: [{ id: 't1' }, { id: 't2' }, { id: 't3' }], threadIds: ['t1', 't2', 't3'] })
  expect(readThread).toHaveBeenCalledTimes(3)
})

test('an ended sign-in is refused without the token in it, and without a pause', async () => {
  const pause = vi.fn(async () => {})
  const readProfile = async () => Promise.reject(googleError(400, { error: 'invalid_grant' }))
  const read = await readWith({ readProfile }, { pause })
  expect(read).toMatchObject({ outcome: 'refused', problem: { answer: { error: 'invalid_grant' } } })
  expect(JSON.stringify(read)).not.toContain('some-refresh')
  expect(pause).not.toHaveBeenCalled()
})

test.each<[string, Partial<GmailReader>]>([
  ['profile', { readProfile: async () => ({}) }],
  ['list', { listThreads: async () => ({ threads: 'none' }) }],
  ['thread', { readThread: async () => 'thread' }],
])('ends with one sentence when Gmail sends an unknown %s', async (_name, gmail) => {
  expect(await readWith(gmail)).toEqual({ outcome: 'failed', reason: expect.stringContaining('does not know') })
})
