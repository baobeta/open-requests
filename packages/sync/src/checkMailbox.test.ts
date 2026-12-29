import { setTimeout as wait } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import type { FakeAccount } from '@open-requests/gmail/fakeGoogle'
import { openToken, sealToken } from '@open-requests/store/sealedToken'
import { checkMailbox, type CheckParts } from './checkMailbox.ts'
import {
  makeAccount,
  makeEmail,
  makeThread,
  openTestMailboxes,
  testSettings,
  type TestMailboxes,
} from './testMailbox.ts'

const GMAIL = '/gmail/v1/users/me'
const CHECKED = { outcome: 'checked' }
const MINUTES_PER_DAY = 24 * 60
const LONG_AGO = '2026-01-01T00:00:00.000Z'
const EXPIRED = { status: 400, body: { error: 'invalid_grant' } }
const failed = { outcome: 'failed' as const, reason: 'The disk is full' }
const problemOf = (problem: string) => ({ outcome: 'problem', problem })

let world: TestMailboxes
let mia: FakeAccount
let personId = ''

beforeEach(async () => {
  world = await openTestMailboxes()
  mia = makeAccount('mia')
  personId = await world.signIn(mia)
  await world.planNow(personId)
})

afterEach(() => world.close())

const check = async (change: Partial<CheckParts> = {}) =>
  checkMailbox(await world.takeJob(), { ...world.parts, ...change })

const checkAgain = async (change: Partial<CheckParts> = {}, minutes = 15) => {
  world.passMinutes(minutes)
  return check(change)
}

const readNextDueAt = async (): Promise<string | null> => {
  const next = await world.jobs.takeDueJob({ now: LONG_AGO, lateSince: LONG_AGO })
  if (next.outcome !== 'nothing-due') throw new Error('A job was due')
  return next.nextDueAt
}

const countRequests = (path: string): number =>
  world.google.requests.filter((request) => request.path === `${GMAIL}/${path}`).length

describe('a check of a mailbox', () => {
  test('reads everything the first time, and plans the next check', async () => {
    expect(await check()).toEqual(CHECKED)
    expect(await world.readThreadIds(personId)).toEqual(['fence-of-mia', 'visit-of-mia'])
    expect(await world.readConnection(personId)).toMatchObject({
      lastFetch: {
        fetchedAt: '2026-11-20T09:00:00.000Z',
        label: 'Clients',
        threadIds: ['visit-of-mia', 'fence-of-mia'],
      },
      historyId: '1000',
      fullFetchAt: '2026-11-20T09:00:00.000Z',
    })
    expect(await readNextDueAt()).toBe('2026-11-20T09:15:00.000Z')
  })

  test('reads only the changes the next time, and notes that it looked', async () => {
    await check()
    const mailbox = world.google.openMailbox(mia)
    mailbox.addThread(makeThread('window'))
    mailbox.changeLabels('fence-of-mia', { removed: ['Clients'] })
    mailbox.addEmail('visit-of-mia', makeEmail('visit-2', 'Is it still planned?'), [])
    world.google.requests.length = 0
    expect(await checkAgain()).toEqual(CHECKED)
    expect(countRequests('threads/fence-of-mia')).toBe(0)
    expect(await world.readThreadIds(personId)).toEqual(['visit-of-mia', 'window'])
    expect(await world.readConnection(personId)).toMatchObject({
      lastFetch: { fetchedAt: '2026-11-20T09:15:00.000Z', threadIds: ['visit-of-mia', 'window'] },
      fullFetchAt: '2026-11-20T09:00:00.000Z',
    })
    world.google.requests.length = 0
    expect(await checkAgain()).toEqual(CHECKED)
    expect(world.google.requests.filter(({ path }) => path.startsWith(`${GMAIL}/threads/`))).toEqual([])
    expect((await world.readLastFetch(personId)).fetchedAt).toBe('2026-11-20T09:30:00.000Z')
  })

  test('keeps a question that waits for longer than Gmail lists its email', async () => {
    await check()
    world.google.behavior.answers[`${GMAIL}/threads`] = { status: 200, body: { threads: [{ id: 'visit-of-mia' }] } }
    expect(await checkAgain()).toEqual(CHECKED)
    expect(await world.readThreadIds(personId)).toEqual(['visit-of-mia'])
    world.google.behavior.answers[`${GMAIL}/threads`] = { status: 200, body: {} }
    for (const days of [12, 1]) {
      expect(await checkAgain({}, days * MINUTES_PER_DAY)).toEqual(CHECKED)
      expect(await world.readThreadIds(personId)).toEqual(['visit-of-mia'])
      expect((await world.readLastFetch(personId)).threadIds).toEqual(['visit-of-mia'])
    }
  })

  test('reads everything when Gmail does not know any more what changed', async () => {
    await check()
    const mailbox = world.google.openMailbox(mia)
    mailbox.addThread(makeThread('window'))
    mailbox.forgetHistory()
    expect(await checkAgain()).toEqual(CHECKED)
    expect(await world.readThreadIds(personId)).toContain('window')
    expect((await world.readConnection(personId)).fullFetchAt).toBe('2026-11-20T09:15:00.000Z')
  })

  test('reads everything when Gmail tells the changes in an unknown form', async () => {
    await check()
    world.google.openMailbox(mia).addThread(makeThread('window'))
    world.google.behavior.answers[`${GMAIL}/history`] = {
      status: 200,
      body: { history: [{ messagesAdded: [{ message: {} }] }], historyId: '1007' },
    }
    expect(await checkAgain()).toEqual(CHECKED)
    expect(await world.readThreadIds(personId)).toContain('window')
    expect(await world.readConnection(personId)).toMatchObject({
      historyId: '1007',
      fullFetchAt: '2026-11-20T09:15:00.000Z',
    })
  })

  test.each([15, 8 * 24 * 60])(
    'keeps the saved emails of a thread in an unknown form, also when it reads everything (after %s minutes)',
    async (minutes) => {
      await check()
      world.google.openMailbox(mia).addEmail('fence-of-mia', makeEmail('fence-2', 'Is it still planned?'))
      world.google.behavior.answers[`${GMAIL}/threads/fence-of-mia`] = { status: 200, body: 'thread' }
      expect(await checkAgain({}, minutes)).toEqual(CHECKED)
      expect(await world.readThreadIds(personId)).toEqual(['fence-of-mia', 'visit-of-mia'])
      expect(await world.readLastFetch(personId)).toMatchObject({
        threadIds: ['fence-of-mia', 'visit-of-mia'],
        leftOutCount: 1,
      })
    },
  )

  test('reads everything when the settings name another label', async () => {
    await check()
    world.google.openMailbox(mia).changeLabels('fence-of-mia', { removed: ['Projects'] })
    await checkAgain({ settings: { ...testSettings, label: 'Projects' } })
    expect(await world.readLastFetch(personId)).toMatchObject({ label: 'Projects', threadIds: ['visit-of-mia'] })
  })

  test('reads everything when an email in the database cannot be read any more', async () => {
    await check()
    const storeOf: CheckParts['people']['storeOf'] = (id) => ({
      ...world.people.storeOf(id),
      readThreads: async () => ({ outcome: 'read', threads: [] }),
    })
    expect(await checkAgain({ people: { ...world.people, storeOf } })).toEqual(CHECKED)
    expect((await world.readConnection(personId)).fullFetchAt).toBe('2026-11-20T09:15:00.000Z')
  })

  test('of one person does not touch the emails of another one', async () => {
    const tomId = await world.signIn(makeAccount('tom'))
    await check()
    await world.planNow(tomId)
    expect(await check()).toEqual(CHECKED)
    expect(await world.readThreadIds(personId)).toEqual(['fence-of-mia', 'visit-of-mia'])
    expect(await world.readThreadIds(tomId)).toEqual(['fence-of-tom', 'visit-of-tom'])
  })
})

describe('Google is not asked at all', () => {
  const expectNoCheck = async (change: Partial<CheckParts> = {}) => {
    world.google.requests.length = 0
    expect(await check(change)).toEqual({ outcome: 'not-allowed' })
    expect(world.google.requests).toEqual([])
    expect(await readNextDueAt()).toBeNull()
  }

  test('for somebody whose address was taken off the list', () =>
    expectNoCheck({ settings: { ...testSettings, signInAddresses: ['tom@mail.example'] } }))

  test('for somebody who did not come for 14 days', () => {
    world.passMinutes(14 * 24 * 60)
    return expectNoCheck()
  })

  test('for somebody who must sign in again', async () => {
    const { sealedToken } = await world.readConnection(personId)
    await world.people.changeToken(personId, sealedToken, { needsSignIn: true })
    await expectNoCheck()
  })
})

describe('a check that fails', () => {
  test('because Google cannot be reached, is tried again after a growing pause and keeps the emails', async () => {
    await check()
    world.google.behavior.answers[`${GMAIL}/threads`] = { status: 400, body: {} }
    expect(await checkAgain()).toEqual(problemOf('unreachable'))
    expect(await readNextDueAt()).toBe('2026-11-20T09:16:00.000Z')
    expect(await checkAgain({}, 1)).toEqual(problemOf('unreachable'))
    expect(await readNextDueAt()).toBe('2026-11-20T09:18:00.000Z')
    expect(await world.readThreadIds(personId)).toEqual(['fence-of-mia', 'visit-of-mia'])
    world.google.behavior.answers = {}
    expect(await checkAgain({}, 2)).toEqual(CHECKED)
    expect(await readNextDueAt()).toBe('2026-11-20T09:33:00.000Z')
  })

  test('because Google refuses the sign-in, is not tried again, and the page learns it', async () => {
    world.google.behavior.answers['/token'] = EXPIRED
    expect(await check()).toEqual(problemOf('sign-in'))
    expect((await world.readConnection(personId)).needsSignIn).toBe(true)
    expect(await readNextDueAt()).toBeNull()
  })

  test('because the saved sign-in cannot be opened, asks for a new one and does not ask Google', async () => {
    const settings = { ...testSettings, tokenKey: Buffer.alloc(32, 2).toString('base64') }
    world.google.requests.length = 0
    expect(await check({ settings })).toEqual(problemOf('sign-in'))
    expect((await world.readConnection(personId)).needsSignIn).toBe(true)
    expect(world.google.requests).toEqual([])
  })

  test.each([
    ['the firm forbids it', { status: 403, body: { error: { errors: [{ reason: 'domainPolicy' }] } } }, 'firm'],
    [
      'Gmail is not enabled',
      { status: 403, body: { error: { errors: [{ reason: 'accessNotConfigured' }] } } },
      'disabled',
    ],
  ])('because %s, is not tried again and keeps the sign-in', async (_name, answer, problem) => {
    world.google.behavior.answers[`${GMAIL}/profile`] = answer
    expect(await check()).toEqual(problemOf(problem))
    expect((await world.readConnection(personId)).needsSignIn).toBe(false)
    expect(await readNextDueAt()).toBeNull()
  })

  test('because it takes too long, ends before another worker may have the job', async () => {
    const readProfile = async () => {
      await wait(20)
      return { emailAddress: mia.address, historyId: '1000' }
    }
    const createReader = (token: string) => ({ ...world.parts.createReader(token), readProfile })
    expect(await check({ createReader, longestCheck: 1 })).toEqual(problemOf('too-slow'))
    expect(await readNextDueAt()).toBe('2026-11-20T09:01:00.000Z')
  })

  test('without a known reason, is tried again and tells nothing about the emails', async () => {
    const createReader = () => {
      throw new Error('When is the visit?')
    }
    expect(await check({ createReader })).toEqual(problemOf('unexpected'))
    expect(await readNextDueAt()).toBe('2026-11-20T09:01:00.000Z')
  })

  test('because the emails cannot be saved, is tried again', async () => {
    const jobs = { ...world.jobs, finishJob: async () => failed }
    expect(await check({ jobs })).toEqual(problemOf('database'))
    expect(await readNextDueAt()).toBe('2026-11-20T09:01:00.000Z')
    expect((await world.readConnection(personId)).lastFetch).toBeNull()
  })

  test('because the database cannot be used at all, leaves the job to the end of its lock', async () => {
    const jobs = { ...world.jobs, finishJob: async () => failed, failJob: async () => failed }
    expect(await check({ jobs })).toEqual(failed)
    expect(await readNextDueAt()).toBe('2026-11-20T09:10:00.000Z')
    const people = { ...world.people, readPerson: async () => failed }
    expect(await checkAgain({ people }, 10)).toEqual(failed)
  })
})

describe('a check that is stopped in the middle', () => {
  const stopWhileGoogleIsAsked = (before: () => Promise<unknown> = async () => null): Partial<CheckParts> => {
    const stopping = new AbortController()
    const listThreads = async () => {
      await before()
      stopping.abort()
      return new Promise<never>(() => {})
    }
    return {
      signal: stopping.signal,
      createReader: (token) => ({ ...world.parts.createReader(token), listThreads }),
    }
  }

  test('ends at once, is not counted as a failed try, and starts again with the next worker', async () => {
    expect(await check(stopWhileGoogleIsAsked())).toEqual({ outcome: 'interrupted' })
    expect(await world.readThreadIds(personId)).toEqual([])
    expect(await world.jobs.readJob(personId)).toMatchObject({
      job: { dueAt: '2026-11-20T09:00:00.000Z', lockedUntil: null, lastProblem: null },
    })
    expect((await world.takeJob()).tries).toBe(0)
  })

  test('because its person is gone, has nothing to tell', async () => {
    const parts = stopWhileGoogleIsAsked(() => world.people.deletePerson(personId))
    expect(await check(parts)).toEqual({ outcome: 'interrupted' })
  })

  test('because its person is gone while the emails are saved, has nothing to tell', async () => {
    const stopping = new AbortController()
    const finishJob: CheckParts['jobs']['finishJob'] = async (...end) => {
      await world.people.deletePerson(personId)
      stopping.abort()
      return world.jobs.finishJob(...end)
    }
    expect(await check({ signal: stopping.signal, jobs: { ...world.jobs, finishJob } })).toEqual({
      outcome: 'interrupted',
    })
  })

  test('while the database cannot be used, says so', async () => {
    const jobs = { ...world.jobs, releaseJob: async () => failed }
    expect(await check({ ...stopWhileGoogleIsAsked(), jobs })).toEqual(failed)
  })

  test('is not mixed up with one that takes too long', async () => {
    const createReader: CheckParts['createReader'] = (token) => ({
      ...world.parts.createReader(token),
      listThreads: () => new Promise<never>(() => {}),
    })
    expect(await check({ createReader, longestCheck: 20 })).toEqual(problemOf('too-slow'))
  })
})

describe('a person who does something while the check runs', () => {
  const duringTheCheck = (act: () => Promise<unknown>): Partial<CheckParts> => ({
    createReader: (token) => {
      const gmail = world.parts.createReader(token)
      const listThreads = vi.fn(async (wish: Parameters<typeof gmail.listThreads>[0]) => {
        await act()
        return gmail.listThreads(wish)
      })
      return { ...gmail, listThreads }
    },
  })

  test('and deletes everything, leaves nothing behind', async () => {
    expect(await check(duringTheCheck(() => world.people.deletePerson(personId)))).toEqual({ outcome: 'job-lost' })
    expect(await world.readThreadIds(personId)).toEqual([])
    expect(await world.people.readConnection(personId)).toEqual({ outcome: 'missing' })
    expect(await readNextDueAt()).toBeNull()
  })

  test('and signs in again after Google refused the old sign-in, is checked at once with the new one', async () => {
    const refuse = Object.assign(new Error('Refused'), { status: 401 })
    const parts = duringTheCheck(async () => {
      const token = await world.askForToken(mia)
      await world.people.signIn(mia, { seal: (id) => sealToken(token, id, testSettings.tokenKey) }, world.readNow())
      throw refuse
    })
    expect(await check(parts)).toEqual({ outcome: 'token-replaced' })
    expect((await world.readConnection(personId)).needsSignIn).toBe(false)
    expect(await readNextDueAt()).toBe('2026-11-20T09:00:00.000Z')
    expect(await check()).toEqual(CHECKED)
  })

  test('and loses the job to another worker, does not write over the newer emails', async () => {
    const parts = duringTheCheck(async () => {
      world.passMinutes(10)
      await world.takeJob()
    })
    expect(await check(parts)).toEqual({ outcome: 'job-lost' })
    expect(await world.readThreadIds(personId)).toEqual([])
  })
})

describe('a sign-in that was sealed with the key from before', () => {
  const tokenKey = Buffer.alloc(32, 2).toString('base64')
  const settings = { ...testSettings, tokenKey, tokenKeyBefore: testSettings.tokenKey }

  test('is sealed again', async () => {
    expect(await check({ settings })).toEqual(CHECKED)
    const { sealedToken } = await world.readConnection(personId)
    expect(openToken(sealedToken, personId, { tokenKey, tokenKeyBefore: null })).toMatchObject({ outcome: 'opened' })
  })

  test('and that Google refuses, asks the person to sign in again', async () => {
    world.google.behavior.answers['/token'] = EXPIRED
    expect(await check({ settings })).toEqual(problemOf('sign-in'))
    expect((await world.readConnection(personId)).needsSignIn).toBe(true)
  })
})
