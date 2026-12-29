import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import type { FetchWish } from '@open-requests/core/gmailFetch'
import type { Email } from '@open-requests/core/mail'
import { startFakeGoogle, type FakeAccount, type FakeGoogle } from './fakeGoogle.ts'
import type { FakeMailbox } from './fakeMailbox.ts'
import { createGmailReader, createGoogleSignIn, type GmailReader } from './googleClient.ts'
import { readChanges, readGmail, type ChangesWish, type GmailRead } from './readGmail.ts'

const GMAIL = '/gmail/v1/users/me'
const client = { clientId: 'some-id', clientSecret: 'some-secret' }
const wish: FetchWish = { query: 'label:"Clients" newer_than:30d', label: 'Clients', limit: 50 }
const { anna } = inventedPeople
const mia = { name: 'Mia Berg', address: 'mia@mail.example', isOwn: true }
const waiting = { pause: async () => {}, signal: new AbortController().signal }

const makeThread = (id: string, body = `When is ${id}?`) =>
  makeCase(id, 'direct', 'Visit', [{ day: '2026-11-02', from: anna, to: [mia], body }]).thread

const makeEmail = (id: string, body: string, from = anna): Email => ({
  id,
  sentAt: '2026-11-03T09:00:00.000Z',
  from,
  to: [from === anna ? mia : anna],
  cc: [],
  subject: 'Visit',
  body,
})

let google: FakeGoogle
let mailbox: FakeMailbox
let gmail: GmailReader

beforeEach(async () => {
  const account: FakeAccount = {
    subject: 'mia',
    address: mia.address,
    threads: ['visit', 'fence', 'roof'].map((id) => makeThread(id)),
  }
  google = await startFakeGoogle(client, account)
  mailbox = google.openMailbox(account)
  const signIn = createGoogleSignIn(
    { client, publicAddress: 'http://127.0.0.1:4310', signInAddresses: [mia.address] },
    google.addresses,
  )
  const started = await signIn.start(false)
  const { headers } = await fetch(started.address, { redirect: 'manual' })
  const code = new URL(headers.get('location') ?? '').searchParams.get('code') ?? ''
  const finished = await signIn.finish(code, started)
  if (finished.outcome === 'refused') throw new Error('Not signed in')
  gmail = createGmailReader(client, finished.refreshToken ?? '', google.addresses)
})

afterEach(() => google.close())

const readEverything = async (from = gmail): Promise<GmailRead> => {
  const read = await readGmail(from, wish, waiting)
  if (read.outcome !== 'read') throw new Error('Nothing was read')
  return read
}

const wishAfter = ({ historyId, threadIds, leftOutIds, withoutTextOf }: GmailRead): ChangesWish => {
  if (historyId === null) throw new Error('Gmail did not say where it is')
  return { ...wish, historyId, threadIds, leftOutIds, withoutTextOf }
}

const askedPaths = async (ask: () => Promise<unknown>): Promise<string[]> => {
  google.requests.length = 0
  await ask()
  return google.requests.map(({ path }) => path.replace(`${GMAIL}/`, ''))
}

describe('the changes of a mailbox', () => {
  test('are nothing when nothing happened, and that costs no thread', async () => {
    const wanted = wishAfter(await readEverything())
    const paths = await askedPaths(async () => {
      expect(await readChanges(gmail, wanted, waiting)).toEqual({
        outcome: 'read',
        threads: [],
        threadIds: ['visit', 'fence', 'roof'],
        leftOutIds: [],
        withoutTextOf: {},
        lastEmailAtOf: {},
        leftOutCount: 0,
        withoutTextCount: 0,
        hasMore: false,
        historyId: wanted.historyId,
      })
    })
    expect(paths).toEqual(['history', 'threads'])
  })

  test('are a reply in a thread of the list, also when Gmail did not give the label to the reply', async () => {
    const wanted = wishAfter(await readEverything())
    mailbox.addEmail('fence', makeEmail('fence-2', 'Is it still planned?'), [])
    const paths = await askedPaths(async () => {
      const read = await readChanges(gmail, wanted, waiting)
      expect(read).toMatchObject({
        outcome: 'read',
        threads: [{ id: 'fence', emails: [{ id: 'fence-1' }, { id: 'fence-2', body: 'Is it still planned?' }] }],
        threadIds: ['fence', 'visit', 'roof'],
      })
    })
    expect(paths).toContain('threads/fence')
    expect(paths.filter((path) => path.startsWith('threads/'))).toHaveLength(1)
  })

  test('are a reply without the label in a thread that was too far down the list before', async () => {
    const shortWish = { ...wish, limit: 2 }
    const read = await readGmail(gmail, shortWish, waiting)
    expect(read).toMatchObject({ threadIds: ['visit', 'fence'], hasMore: true })
    if (read.outcome !== 'read') throw new Error('Nothing was read')
    mailbox.addEmail('roof', makeEmail('roof-2', 'Is it still planned?'), [])
    expect(await readChanges(gmail, { ...wishAfter(read), limit: 2 }, waiting)).toMatchObject({
      threads: [{ id: 'roof' }],
      threadIds: ['roof', 'visit'],
      hasMore: true,
    })
  })

  test('take a thread off the list that Gmail does not list any more, also in a quiet mailbox', async () => {
    const wanted = wishAfter(await readEverything())
    google.behavior.answers[`${GMAIL}/threads`] = { status: 200, body: { threads: [{ id: 'visit' }] } }
    expect(await readChanges(gmail, wanted, waiting)).toMatchObject({ threads: [], threadIds: ['visit'] })
  })

  test('know the emails of the owner, so an answer counts as one', async () => {
    const wanted = wishAfter(await readEverything())
    mailbox.addEmail('visit', makeEmail('visit-2', 'On Monday.', mia), [])
    expect(await readChanges(gmail, wanted, waiting)).toMatchObject({
      threads: [{ emails: [{ to: [{ isOwn: true }] }, { from: { isOwn: true }, body: 'On Monday.' }] }],
    })
  })

  test('are a new thread with the label, and a thread that got the label later', async () => {
    const wanted = wishAfter(await readEverything())
    mailbox.addThread(makeThread('window'))
    mailbox.addThread(makeThread('door'), [])
    mailbox.changeLabels('door', { added: ['Clients'] })
    expect(await readChanges(gmail, wanted, waiting)).toMatchObject({
      threads: [{ id: 'door' }, { id: 'window' }],
      threadIds: ['door', 'window', 'visit', 'fence', 'roof'],
    })
  })

  test('never contain a thread without the label, and it is not even read', async () => {
    const wanted = wishAfter(await readEverything())
    mailbox.addThread(makeThread('private'), [])
    mailbox.addEmail('private', makeEmail('private-2', 'See you tonight'), [])
    const paths = await askedPaths(async () => {
      expect(await readChanges(gmail, wanted, waiting)).toMatchObject({ outcome: 'read', threads: [] })
    })
    expect(paths.toSorted()).toEqual(['history', 'threads'])
    mailbox.addThread(makeThread('window'))
    const pathsWithNews = await askedPaths(() => readChanges(gmail, wanted, waiting))
    expect(pathsWithNews.filter((path) => path.startsWith('threads/'))).toEqual(['threads/window'])
  })

  test.each<[string, (from: FakeMailbox) => void]>([
    ['lost the label', (from) => from.changeLabels('fence', { removed: ['Clients'] })],
    ['is in the trash', (from) => from.changeLabels('fence', { added: ['TRASH'] })],
    ['was deleted', (from) => from.removeThread('fence')],
  ])('take a thread off the list that %s', async (_name, change) => {
    const wanted = wishAfter(await readEverything())
    change(mailbox)
    const paths = await askedPaths(async () => {
      expect(await readChanges(gmail, wanted, waiting)).toMatchObject({ threads: [], threadIds: ['visit', 'roof'] })
    })
    expect(paths.toSorted()).toEqual(['history', 'threads'])
  })

  test('bring a thread back that left the trash', async () => {
    mailbox.changeLabels('fence', { added: ['TRASH'] })
    const wanted = wishAfter(await readEverything())
    expect(wanted.threadIds).toEqual(['visit', 'roof'])
    mailbox.changeLabels('fence', { removed: ['TRASH'] })
    expect(await readChanges(gmail, wanted, waiting)).toMatchObject({ threads: [{ id: 'fence' }] })
  })

  test('do not contain an email that was only read or starred in Gmail', async () => {
    const wanted = wishAfter(await readEverything())
    mailbox.changeLabels('fence', { added: ['STARRED'], removed: ['UNREAD'] })
    const paths = await askedPaths(async () => {
      const read = await readChanges(gmail, wanted, waiting)
      expect(read).toMatchObject({ outcome: 'read', threads: [] })
      expect(read).not.toMatchObject({ historyId: wanted.historyId })
    })
    expect(paths.toSorted()).toEqual(['history', 'threads'])
  })

  test('go on where the last check ended', async () => {
    const wanted = wishAfter(await readEverything())
    mailbox.addThread(makeThread('window'))
    const first = await readChanges(gmail, wanted, waiting)
    if (first.outcome !== 'read') throw new Error('Nothing was read')
    expect(first.historyId).not.toBe(wanted.historyId)
    const second = await readChanges(gmail, { ...wanted, ...first }, waiting)
    expect(second).toMatchObject({ threads: [], threadIds: first.threadIds, historyId: first.historyId })
  })

  test('are the same list as a full fetch after everything together', async () => {
    const wanted = wishAfter(await readEverything())
    mailbox.addThread(makeThread('window'))
    mailbox.changeLabels('roof', { removed: ['Clients'] })
    mailbox.addEmail('visit', makeEmail('visit-2', 'On Monday.', mia), [])
    mailbox.addEmail('fence', makeEmail('fence-2', ''), [])
    const changes = await readChanges(gmail, wanted, waiting)
    const { threads, ownAddress: _ownAddress, ...everything } = await readEverything()
    expect(changes).toMatchObject(everything)
    expect(changes).toMatchObject({ threads: threads.filter(({ id }) => id !== 'roof') })
  })

  test('are read over many pages', async () => {
    const wanted = wishAfter(await readEverything())
    for (let index = 0; index < 501; index += 1) mailbox.changeLabels('fence', { added: ['STARRED'] })
    mailbox.addThread(makeThread('window'))
    const paths = await askedPaths(async () => {
      expect(await readChanges(gmail, wanted, waiting)).toMatchObject({ threads: [{ id: 'window' }] })
    })
    expect(paths.filter((path) => path === 'history')).toHaveLength(2)
  })

  test('are not known any more when the last check is too long ago', async () => {
    const wanted = wishAfter(await readEverything())
    mailbox.addThread(makeThread('window'))
    mailbox.forgetHistory()
    expect(await readChanges(gmail, wanted, waiting)).toEqual({ outcome: 'too-old' })
  })
})

describe('a thread that cannot be read', () => {
  test('is left out when it is gone in the meantime, and the others are read', async () => {
    const wanted = wishAfter(await readEverything())
    mailbox.addThread(makeThread('window'))
    mailbox.addThread(makeThread('door'))
    google.behavior.answers[`${GMAIL}/threads/window`] = { status: 404, body: {} }
    expect(await readChanges(gmail, wanted, waiting)).toMatchObject({
      outcome: 'read',
      threads: [{ id: 'door' }],
      threadIds: ['door', 'visit', 'fence', 'roof'],
      leftOutIds: ['window'],
      leftOutCount: 1,
    })
  })

  test('does not stop the check when it is the only change, and is read at the next check', async () => {
    const wanted = wishAfter(await readEverything())
    mailbox.addThread(makeThread('window'))
    google.behavior.answers[`${GMAIL}/threads/window`] = { status: 200, body: 'thread' }
    const read = await readChanges(gmail, wanted, waiting)
    expect(read).toMatchObject({ threads: [], leftOutIds: ['window'], threadIds: ['visit', 'fence', 'roof'] })
    google.behavior.answers = {}
    expect(await readChanges(gmail, { ...wanted, ...read }, waiting)).toMatchObject({
      threads: [{ id: 'window' }],
      leftOutCount: 0,
    })
  })
})

test('a changed thread in an unknown form keeps its saved emails until Gmail sends it in a known one', async () => {
  const wanted = wishAfter(await readEverything())
  mailbox.addEmail('fence', makeEmail('fence-2', 'Is it still planned?'), [])
  google.behavior.answers[`${GMAIL}/threads/fence`] = { status: 200, body: 'thread' }
  const read = await readChanges(gmail, wanted, waiting)
  expect(read).toMatchObject({ threads: [], threadIds: ['fence', 'visit', 'roof'], leftOutIds: ['fence'] })
  google.behavior.answers = {}
  expect(await readChanges(gmail, { ...wanted, ...read }, waiting)).toMatchObject({
    threads: [{ id: 'fence', emails: [{ id: 'fence-1' }, { id: 'fence-2' }] }],
    threadIds: ['fence', 'visit', 'roof'],
    leftOutCount: 0,
  })
})

describe('a check of the changes that fails', () => {
  test.each(['history', 'threads', 'profile'])('because Google has a problem with %s', async (path) => {
    const wanted = wishAfter(await readEverything())
    mailbox.addThread(makeThread('window'))
    google.behavior.answers[`${GMAIL}/${path}`] = { status: 400, body: {} }
    expect(await readChanges(gmail, wanted, waiting)).toEqual({
      outcome: 'refused',
      problem: expect.objectContaining({ status: 400 }),
    })
  })

  test.each<[string, unknown]>([
    ['history', { history: [] }],
    ['threads', { threads: 'none' }],
    ['profile', {}],
  ])('because Google sends %s in an unknown form', async (path, body) => {
    const wanted = wishAfter(await readEverything())
    mailbox.addThread(makeThread('window'))
    google.behavior.answers[`${GMAIL}/${path}`] = { status: 200, body }
    expect(await readChanges(gmail, wanted, waiting)).toEqual({
      outcome: 'failed',
      reason: expect.stringContaining('does not know'),
    })
  })

  test('waits first when Google limits the speed', async () => {
    const wanted = wishAfter(await readEverything())
    google.behavior.answers[`${GMAIL}/history`] = { status: 429, body: {} }
    const pause = vi.fn(async () => {
      google.behavior.answers = {}
    })
    expect(await readChanges(gmail, wanted, { ...waiting, pause })).toMatchObject({ outcome: 'read' })
    expect(pause).toHaveBeenCalledTimes(1)
  })

  test('stops when somebody ends it', async () => {
    const stopping = new AbortController()
    const wanted = wishAfter(await readEverything())
    stopping.abort()
    expect(await readChanges(gmail, wanted, { ...waiting, signal: stopping.signal })).toEqual({ outcome: 'stopped' })
  })
})
