import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { makeCase, inventedPeople } from '@open-requests/core/case'
import { FETCH_PATH, LIST_PATH, SESSION_PATH } from '@open-requests/core/localServer'
import { openToken, sealToken } from '@open-requests/store/sealedToken'
import { createTestBrowser, type TestBrowser } from './testBrowser.ts'
import {
  mia,
  openTestWorld,
  readAccount,
  readList,
  STARTED_AT,
  testSettings,
  waitForFetch,
  type TestWorld,
} from './testWorld.ts'

const THREADS = '/gmail/v1/users/me/threads'
const PROFILE = '/gmail/v1/users/me/profile'
const EXPIRED = { status: 400, body: { error: 'invalid_grant' } }
const TOO_FAST = { status: 403, body: { error: { errors: [{ reason: 'rateLimitExceeded' }] } } }

let world: TestWorld

beforeEach(async () => {
  world = await openTestWorld()
})

afterEach(() => world.close())

const startFetch = async (browser: TestBrowser): Promise<unknown> =>
  JSON.parse((await browser.send(FETCH_PATH, { method: 'POST' })).body)

const reportOfCheck = (problem: string) =>
  expect.stringMatching(new RegExp(`^The check [0-9a-f-]+ failed \\(${problem}\\)$`))

const notStarted = (words: string) => ({ outcome: 'not-started', reason: expect.stringContaining(words) })

const signInAndFetch = async (): Promise<TestBrowser> => {
  const { browser } = await world.signInAs(mia)
  await waitForFetch(browser)
  return browser
}

const readConnectionOf = async (browser: TestBrowser) => {
  const read = await world.people.readConnection(await world.personIdOf(browser))
  if (read.outcome !== 'read') throw new Error('No connection')
  return read.connection
}

const { thread: newThread } = makeCase('fence', 'direct', 'Fence', [
  {
    day: '2026-11-20',
    from: inventedPeople.paul,
    to: [{ name: 'mia', address: mia.address }],
    body: 'How high is the fence?',
  },
])

describe('the emails of a person', () => {
  test('are fetched after the first sign-in, and the page can see when', async () => {
    world.google.behavior.delayInMilliseconds = 20
    const { browser } = await world.signInAs(mia)
    expect((await readAccount(browser)).mailbox).toMatchObject({ isFetching: true, fetchedAt: null, problem: null })
    expect(await readList(browser)).toMatchObject({ threadCount: 0, items: [] })
    const { mailbox } = await waitForFetch(browser)
    expect(mailbox).toEqual({
      isFetching: false,
      fetchedAt: STARTED_AT,
      hasMore: false,
      leftOutCount: 0,
      nextFetchAt: '2026-11-20T09:05:00.000Z',
      isPlanned: true,
      needsSignIn: false,
      problem: null,
    })
    expect(await readList(browser)).toMatchObject({ threadCount: 1, items: [{ quote: 'When is the visit of mia?' }] })
    expect(world.reported).toEqual([])
  })

  test('are only those with the label of the server', async () => {
    await signInAndFetch()
    const asked = world.google.requests.filter(({ path }) => path === THREADS)
    expect(asked.map(({ query }) => query.q)).toEqual(['label:"Clients" newer_than:30d'])
  })

  test('are fetched again when the person asks for it, and the list is made again', async () => {
    const browser = await signInAndFetch()
    mia.threads.push(newThread)
    world.passMinutes(5)
    expect(await startFetch(browser)).toEqual({ outcome: 'started' })
    expect((await waitForFetch(browser)).mailbox.fetchedAt).toBe('2026-11-20T09:05:00.000Z')
    expect((await readList(browser)).items.map(({ quote }) => quote)).toEqual(
      expect.arrayContaining(['When is the visit of mia?', 'How high is the fence?']),
    )
    mia.threads.pop()
  })

  test('come without a thread that is gone from Gmail in the meantime, and the page says how many are left out', async () => {
    mia.threads.push(newThread, {
      ...newThread,
      id: 'no-text',
      emails: newThread.emails.map((email) => ({ ...email, body: '' })),
    })
    world.google.behavior.answers[`${THREADS}/${newThread.id}`] = { status: 404, body: {} }
    const { browser } = await world.signInAs(mia)
    const { mailbox } = await waitForFetch(browser)
    mia.threads.splice(1)
    expect(mailbox).toMatchObject({ problem: null, leftOutCount: 1 })
    expect(await readList(browser)).toMatchObject({ threadCount: 1, ownMail: { leftOutCount: 1, withoutTextCount: 1 } })
  })

  test('stay as they were when every thread of a new fetch is gone before it could be read', async () => {
    const browser = await signInAndFetch()
    world.google.openMailbox(mia).forgetHistory()
    world.google.behavior.answers[`${THREADS}/${mia.threads[0]?.id}`] = { status: 404, body: {} }
    world.passMinutes(5)
    await startFetch(browser)
    const { mailbox } = await waitForFetch(browser)
    expect(mailbox.problem).toContain('gone before')
    expect(mailbox.fetchedAt).toBe(STARTED_AT)
    expect(await readList(browser)).toMatchObject({ threadCount: 1 })
  })

  test('are only those of the last fetch, also when the database still has older ones', async () => {
    mia.threads.push(newThread)
    const browser = await signInAndFetch()
    mia.threads.pop()
    expect(await readList(browser)).toMatchObject({ threadCount: 2 })
    world.passMinutes(5)
    await startFetch(browser)
    await waitForFetch(browser)
    expect(await readList(browser)).toMatchObject({ threadCount: 1, items: [{ quote: 'When is the visit of mia?' }] })
  })

  test('never look as if nothing was fetched when a fetch ends while the page asks for the state', async () => {
    world.google.behavior.delayInMilliseconds = 20
    const { browser } = await world.signInAs(mia)
    const { readConnection } = world.people
    vi.spyOn(world.people, 'readConnection').mockImplementationOnce(async (personId) => {
      const readBeforeTheEnd = await readConnection(personId)
      await waitForFetch(browser)
      return readBeforeTheEnd
    })
    expect((await readAccount(browser)).mailbox).toMatchObject({ fetchedAt: null, isFetching: true })
  })

  test('are not fetched twice at once, or again within 5 minutes', async () => {
    world.google.behavior.delayInMilliseconds = 20
    const { browser } = await world.signInAs(mia)
    expect(await Promise.all([startFetch(browser), startFetch(browser)])).toEqual([
      notStarted('already'),
      notStarted('already'),
    ])
    await waitForFetch(browser)
    world.passMinutes(4.9)
    expect(await startFetch(browser)).toEqual(notStarted('5 minutes'))
    expect(world.google.requests.filter(({ path }) => path === THREADS)).toHaveLength(1)
    world.passMinutes(0.1)
    await Promise.all([startFetch(browser), startFetch(browser)])
    await waitForFetch(browser)
    expect(world.google.requests.filter(({ path }) => path === THREADS)).toHaveLength(2)
  })
})

describe('a new sign-in', () => {
  const FORBIDDEN = { status: 403, body: { error: { errors: [{ reason: 'domainPolicy' }] } } }

  test('checks the emails again when the firm had forbidden it, and Google was not asked in between', async () => {
    world.google.behavior.answers[PROFILE] = FORBIDDEN
    const browser = await signInAndFetch()
    const personId = await world.personIdOf(browser)
    expect((await readAccount(browser)).mailbox).toMatchObject({
      problem: expect.stringContaining('administrator'),
      isPlanned: false,
    })
    expect(await world.jobs.readJob(personId)).toMatchObject({ job: { dueAt: null } })
    world.google.behavior.answers = {}
    world.passMinutes(1)
    await browser.signIn()
    expect((await waitForFetch(browser)).mailbox).toMatchObject({
      problem: null,
      isPlanned: true,
      fetchedAt: world.readNow(),
    })
  })

  test('shortly after a check leaves the next check at its time', async () => {
    const browser = await signInAndFetch()
    const personId = await world.personIdOf(browser)
    world.passMinutes(4)
    await browser.signIn()
    expect(await world.jobs.readJob(personId)).toMatchObject({
      job: { dueAt: '2026-11-20T09:15:00.000Z', isAskedByPerson: false },
    })
    expect(world.google.requests.filter(({ path }) => path === THREADS)).toHaveLength(1)
  })
})

test('a server that stops does not wait for a running check, and the next server does it again', async () => {
  world.google.behavior.delayInMilliseconds = 20
  const { browser } = await world.signInAs(mia)
  expect((await readAccount(browser)).mailbox.isFetching).toBe(true)
  await world.server.close()
  expect((await readConnectionOf(browser)).lastFetch).toBeNull()
  expect(world.reported).toEqual([])
  world.server = world.createServer()
  await vi.waitFor(async () => expect((await readConnectionOf(browser)).lastFetch?.fetchedAt).toBe(STARTED_AT))
})

test('a click while the worker does not run says so after some time', async () => {
  const browser = await signInAndFetch()
  const personId = await world.personIdOf(browser)
  world.passMinutes(6)
  await world.jobs.planJob(personId, { dueAt: world.readNow(), isAskedByPerson: true })
  expect((await readAccount(browser)).mailbox).toMatchObject({ isFetching: true, problem: null })
  world.passMinutes(5)
  const { mailbox } = await readAccount(browser)
  expect(mailbox).toMatchObject({ isFetching: false, problem: expect.stringContaining('has not started yet') })
  expect(await startFetch(browser)).toEqual(notStarted('has not started yet'))
})

describe('a fetch that fails', () => {
  test('because Google refuses the sign-in, asks for a new one and keeps the earlier emails', async () => {
    const browser = await signInAndFetch()
    world.passMinutes(6)
    world.google.behavior.answers['/token'] = EXPIRED
    await startFetch(browser)
    const { mailbox } = await waitForFetch(browser)
    expect(mailbox).toMatchObject({
      needsSignIn: true,
      fetchedAt: STARTED_AT,
      problem: expect.stringContaining('Sign in again'),
    })
    expect(await readList(browser)).toMatchObject({ threadCount: 1 })
    expect(world.reported).toEqual([reportOfCheck('sign-in')])
    expect(await startFetch(browser)).toEqual(notStarted('Sign in again'))

    world.google.behavior.answers = {}
    world.passMinutes(1)
    await browser.signIn()
    expect((await waitForFetch(browser)).mailbox).toMatchObject({ needsSignIn: false, problem: null })
  })

  test.each([
    ['Google has a problem', { status: 404, body: {} }, 'could not be reached', 'unreachable'],
    ['Google asks for a pause again and again', TOO_FAST, 'limits', 'too-fast'],
    ['Google sends something unknown', { status: 200, body: { threads: 'none' } }, 'does not know', 'unknown-answer'],
  ])('because %s, keeps the sign-in and the earlier emails', async (_name, answer, words, problemInReport) => {
    const browser = await signInAndFetch()
    world.passMinutes(6)
    world.google.behavior.answers[THREADS] = answer
    await startFetch(browser)
    const { mailbox } = await waitForFetch(browser)
    expect(mailbox).toMatchObject({
      needsSignIn: false,
      fetchedAt: STARTED_AT,
      problem: expect.stringContaining(words),
    })
    expect(await readList(browser)).toMatchObject({ threadCount: 1 })
    expect(world.reported).toEqual([reportOfCheck(problemInReport)])
    world.google.behavior.answers = {}
    world.passMinutes(1)
    expect(await startFetch(browser)).toEqual({ outcome: 'started' })
    expect((await waitForFetch(browser)).mailbox.problem).toBeNull()
  })

  test('cannot be started again and again, so it does not flood Google', async () => {
    const browser = await signInAndFetch()
    world.passMinutes(6)
    world.google.behavior.answers[THREADS] = { status: 404, body: {} }
    expect(await startFetch(browser)).toEqual({ outcome: 'started' })
    const { problem } = (await waitForFetch(browser)).mailbox
    const askedBefore = world.google.requests.length
    world.passMinutes(0.9)
    for (let tries = 0; tries < 10; tries += 1) expect(await startFetch(browser)).toEqual(notStarted('1 minute'))
    expect(world.google.requests).toHaveLength(askedBefore)
    expect((await readAccount(browser)).mailbox).toMatchObject({ isFetching: false, problem })
  })

  test('without a known reason, is told and does not block the next one', async () => {
    const storeOf = vi.spyOn(world.people, 'storeOf').mockImplementationOnce(() => {
      throw Object.assign(new Error('When is the visit?'), { code: 'EACCES' })
    })
    const { browser } = await world.signInAs(mia)
    const { mailbox } = await waitForFetch(browser)
    storeOf.mockRestore()
    expect(mailbox.problem).toContain('Try again')
    expect(world.reported).toEqual([reportOfCheck('unexpected')])
    world.passMinutes(1)
    expect(await startFetch(browser)).toEqual({ outcome: 'started' })
    await waitForFetch(browser)
  })

  test('because the database did not save the emails, does not count as fetched', async () => {
    vi.spyOn(world.jobs, 'finishJob').mockResolvedValueOnce({ outcome: 'failed', reason: 'The disk is full' })
    const { browser } = await world.signInAs(mia)
    expect((await waitForFetch(browser)).mailbox).toMatchObject({
      fetchedAt: null,
      problem: expect.stringContaining('could not be fetched and saved'),
    })
    expect(world.reported).toEqual([reportOfCheck('database')])
  })

  test('to start, or whose state is not known, is a failure of the server and never a sign-out', async () => {
    const browser = await signInAndFetch()
    const failed = { outcome: 'failed' as const, reason: 'The disk is full' }
    vi.spyOn(world.people, 'readConnection').mockResolvedValueOnce(failed).mockResolvedValueOnce(failed)
    expect(await browser.send(FETCH_PATH, { method: 'POST' })).toMatchObject({ statusCode: 500 })
    expect(await browser.open(SESSION_PATH)).toMatchObject({ statusCode: 500 })
    expect(world.reported).toEqual([
      `${FETCH_PATH} could not be answered (The disk is full)`,
      `${SESSION_PATH} could not be answered (The disk is full)`,
    ])
  })

  test('to start after the sign-in is reported, and the person is signed in all the same', async () => {
    vi.spyOn(world.people, 'readConnection').mockResolvedValueOnce({ outcome: 'failed', reason: 'The disk is full' })
    const { browser, answer } = await world.signInAs(mia)
    expect(answer.headers.location).toBe('/')
    expect(world.reported).toEqual(['The checks could not be planned (The disk is full)'])
    expect((await readAccount(browser)).mailbox).toMatchObject({ isFetching: false, fetchedAt: null })
  })

  test('with an old token while the person signs in again, runs once more with the new one', async () => {
    const browser = await signInAndFetch()
    world.passMinutes(6)
    const { sealedToken } = await readConnectionOf(browser)
    const changeToken = world.people.changeToken
    vi.spyOn(world.people, 'changeToken').mockImplementationOnce(async (...change) => {
      world.google.behavior.answers = {}
      const sealAgain = (personId: string): string => {
        const opened = openToken(sealedToken, personId, testSettings)
        return opened.outcome === 'opened' ? sealToken(opened.token, personId, testSettings.tokenKey) : ''
      }
      await world.people.signIn(mia, { seal: sealAgain }, STARTED_AT)
      return changeToken(...change)
    })
    world.google.behavior.answers['/token'] = EXPIRED
    await startFetch(browser)
    expect((await waitForFetch(browser)).mailbox).toMatchObject({ needsSignIn: false, problem: null })
    expect((await readConnectionOf(browser)).lastFetch?.fetchedAt).toBe('2026-11-20T09:06:00.000Z')
  })
})

test('emails that are missing in the database are named with what helps', async () => {
  const browser = await signInAndFetch()
  const { readMailbox } = world.people
  const read = vi.spyOn(world.people, 'readMailbox').mockImplementation(async (personId) => ({
    ...(await readMailbox(personId)),
    threads: [],
  }))
  const answer = await browser.open(LIST_PATH)
  expect(answer).toMatchObject({ statusCode: 410, body: expect.stringContaining('Check for new email') })
  expect(world.reported).toEqual([expect.stringContaining('are missing in the database')])
  read.mockRestore()
  expect(await readList(browser)).toMatchObject({ threadCount: 1 })
})

describe('a label that was changed in the settings', () => {
  const startAgainWithOtherLabel = async (old: TestBrowser): Promise<TestBrowser> => {
    await world.server.close()
    world.server = world.createServer({ label: 'Projects' })
    const browser = createTestBrowser(world.server)
    for (const [name, value] of old.cookies) browser.cookies.set(name, value)
    return browser
  }

  test('is not fetched more often than every 5 minutes, also when the label changes again and again', async () => {
    const browser = await startAgainWithOtherLabel(await signInAndFetch())
    world.passMinutes(4)
    expect((await readAccount(browser)).mailbox.isFetching).toBe(false)
    expect(world.google.requests.filter(({ path }) => path === THREADS)).toHaveLength(1)
  })

  test('is fetched by itself, and until then the list has the name of the label that it shows', async () => {
    const old = await signInAndFetch()
    expect((await readList(old)).mailboxName).toContain('label Clients')
    const browser = await startAgainWithOtherLabel(old)
    expect((await readList(browser)).mailboxName).toContain('label Clients')
    mia.threads.push(newThread)
    world.passMinutes(5)
    expect((await readAccount(browser)).mailbox).toMatchObject({ isFetching: true, fetchedAt: STARTED_AT })
    expect((await waitForFetch(browser)).mailbox.fetchedAt).toBe('2026-11-20T09:05:00.000Z')
    mia.threads.pop()
    expect(await readList(browser)).toMatchObject({
      mailboxName: expect.stringContaining('label Projects'),
      threadCount: 2,
    })
    const asked = world.google.requests.filter(({ path }) => path === THREADS)
    expect(asked.at(-1)?.query.q).toBe('label:"Projects" newer_than:30d')
    expect(asked).toHaveLength(2)
  })

  test('that cannot be fetched keeps the earlier list, and is not tried again and again', async () => {
    const browser = await startAgainWithOtherLabel(await signInAndFetch())
    world.passMinutes(5)
    world.google.behavior.answers[THREADS] = { status: 404, body: {} }
    const { mailbox } = await waitForFetch(browser)
    expect(mailbox.problem).toContain('could not be reached')
    for (let asked = 0; asked < 5; asked += 1) await readAccount(browser)
    expect(world.google.requests.filter(({ path }) => path === THREADS)).toHaveLength(2)
    expect((await readList(browser)).mailboxName).toContain('label Clients')
  })
})

describe('the key of the sealed token', () => {
  const NEW_KEY = Buffer.alloc(32, 2).toString('base64')

  const useServerWith = async (change: { tokenKey: string; tokenKeyBefore: string | null }) => {
    await world.server.close()
    world.server = world.createServer(change)
  }

  const comeBack = async (old: TestBrowser): Promise<TestBrowser> => {
    const browser = createTestBrowser(world.server)
    for (const [name, value] of old.cookies) browser.cookies.set(name, value)
    await browser.showPersonOfSession()
    return browser
  }

  test('can be changed: the token is sealed again at the next fetch', async () => {
    const old = await signInAndFetch()
    await useServerWith({ tokenKey: NEW_KEY, tokenKeyBefore: testSettings.tokenKey })
    const browser = await comeBack(old)
    world.passMinutes(6)
    expect(await startFetch(browser)).toEqual({ outcome: 'started' })
    expect((await waitForFetch(browser)).mailbox).toMatchObject({ problem: null, needsSignIn: false })
    const { sealedToken } = await readConnectionOf(browser)
    const keys = { tokenKey: NEW_KEY, tokenKeyBefore: null }
    expect(openToken(sealedToken, await world.personIdOf(browser), keys)).toMatchObject({
      outcome: 'opened',
      mustBeSealedAgain: false,
    })
  })

  test('can be changed, and a sign-in that Google refuses then is asked for after one try', async () => {
    const old = await signInAndFetch()
    await useServerWith({ tokenKey: NEW_KEY, tokenKeyBefore: testSettings.tokenKey })
    const browser = await comeBack(old)
    world.passMinutes(6)
    const countTokenRequests = () => world.google.requests.filter(({ path }) => path === '/token').length
    const askedBefore = countTokenRequests()
    world.google.behavior.answers['/token'] = EXPIRED
    await startFetch(browser)
    expect((await waitForFetch(browser)).mailbox).toMatchObject({ needsSignIn: true })
    expect(countTokenRequests() - askedBefore).toBe(1)
  })

  test('that is lost needs one new sign-in and not two, because Google is asked for the permission again', async () => {
    const old = await signInAndFetch()
    await useServerWith({ tokenKey: NEW_KEY, tokenKeyBefore: null })
    const browser = await comeBack(old)
    world.passMinutes(6)
    await browser.signIn()
    expect(world.google.requests.filter(({ query }) => query.prompt === 'consent')).toHaveLength(1)
    const { mailbox } = await waitForFetch(browser)
    expect(mailbox).toMatchObject({ needsSignIn: false, problem: null, fetchedAt: '2026-11-20T09:06:00.000Z' })
    expect(world.reported).toEqual([])
  })

  test('that is lost asks for a new sign-in', async () => {
    const old = await signInAndFetch()
    await useServerWith({ tokenKey: NEW_KEY, tokenKeyBefore: null })
    const browser = await comeBack(old)
    world.passMinutes(6)
    await startFetch(browser)
    expect((await waitForFetch(browser)).mailbox).toMatchObject({
      needsSignIn: true,
      problem: expect.stringContaining('Sign in again'),
    })
    expect(world.google.requests.filter(({ path }) => path === PROFILE)).toHaveLength(1)
  })
})
