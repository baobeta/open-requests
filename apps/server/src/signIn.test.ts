import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { get } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FastifyInstance } from 'fastify'
import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { readAccountAnswer } from '@open-requests/core/accountMessages'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import {
  DRAFTS_PATH,
  LIST_PATH,
  MARKS_PATH,
  SECURITY_HEADERS,
  SESSION_PATH,
  SIGN_IN_ANSWER_PATH,
  SIGN_IN_PATH,
  SIGN_OUT_PATH,
} from '@open-requests/core/localServer'
import { readLoadedMarks, writeMarkWish } from '@open-requests/core/markMessages'
import { readPageList } from '@open-requests/core/pageList'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { startFakeGoogle, type FakeGoogle } from '@open-requests/gmail/fakeGoogle'
import { createGoogleSignIn } from '@open-requests/gmail/googleClient'
import { hashSecret } from '@open-requests/store/hashes'
import { openInMemoryDatabase, type Database } from '@open-requests/store/openDatabase'
import type { People } from '@open-requests/store/people'
import { createPeople } from '@open-requests/store/postgresPeople'
import { createPageServerWithSignIn } from './pageServer.ts'
import { createTestBrowser, PUBLIC_ADDRESS } from './testBrowser.ts'

const SESSION = '__Host-session'
const ATTEMPT = '__Host-sign-in'
const STARTED_AT = '2026-11-20T09:00:00.000Z'
const MINUTE = 60_000

const settings: ServerSettings = {
  client: { clientId: 'some-id', clientSecret: 'some-secret' },
  publicAddress: PUBLIC_ADDRESS,
  tokenKey: Buffer.alloc(32, 1).toString('base64'),
  tokenKeyBefore: null,
  signInAddresses: ['mia@mail.example', 'tom@mail.example'],
  label: 'Clients',
  firmDomain: null,
}

const { anna } = inventedPeople
const makeAccount = (name: string) => {
  const own = { name, address: `${name}@mail.example` }
  const { thread } = makeCase(`visit-of-${name}`, 'direct', 'Visit', [
    { day: '2026-11-02', from: anna, to: [{ ...own, isOwn: true }], body: `When is the visit of ${name}?` },
  ])
  return { subject: `subject-of-${name}`, address: own.address, threads: [thread] }
}
const mia = makeAccount('mia')
const tom = makeAccount('tom')
const eve = makeAccount('eve')

const pageDirectory = await mkdtemp(join(tmpdir(), 'open-requests-sign-in-'))
await writeFile(join(pageDirectory, 'index.html'), '<h1>Page</h1>')

let database: Database
let people: People
let google: FakeGoogle
let now: Date
let server: FastifyInstance
let reported: string[]

const createServer = (change: Partial<ServerSettings> = {}, peopleOfServer = people) =>
  createPageServerWithSignIn({
    pageDirectory,
    readCurrentTime: () => now,
    reportFailure: (description) => reported.push(description),
    settings: { ...settings, ...change },
    google: createGoogleSignIn({ ...settings, ...change }, google.addresses),
    people: peopleOfServer,
  })

beforeEach(async () => {
  database = openInMemoryDatabase()
  people = createPeople(database)
  google = await startFakeGoogle(settings.client, mia)
  now = new Date(STARTED_AT)
  reported = []
  server = createServer()
})

afterEach(async () => {
  await server.close()
  await google.close()
  await database.close()
})

afterAll(() => rm(pageDirectory, { recursive: true }))

const passMinutes = (minutes: number): void => {
  now = new Date(now.getTime() + minutes * MINUTE)
}

const signInAs = async (account: typeof mia) => {
  google.behavior.account = account
  const browser = createTestBrowser(server)
  const answer = await browser.signIn()
  return { browser, answer }
}

const personIdOf = async (sessionToken = ''): Promise<string> => {
  const read = await people.readSession(hashSecret(sessionToken))
  if (read.outcome !== 'read') throw new Error('No session')
  return read.person.personId
}

describe('a sign-in', () => {
  test('ends at the page with a session that a script cannot read', async () => {
    const { browser, answer } = await signInAs(mia)
    expect(answer).toMatchObject({ statusCode: 302, headers: { location: '/' } })
    expect(answer.cookies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: SESSION,
          value: expect.stringMatching(/^[\w-]{43}$/),
          httpOnly: true,
          secure: true,
          sameSite: 'Lax',
          path: '/',
          maxAge: 28_800,
        }),
      ]),
    )
    expect(answer.cookies.find(({ name }) => name === SESSION)).not.toHaveProperty('domain')
    expect(browser.cookies.has(ATTEMPT)).toBe(false)
    const session = await browser.open(SESSION_PATH)
    expect(readAccountAnswer(session.body)).toMatchObject({ outcome: 'signed-in', address: 'mia@mail.example' })
    expect(reported).toEqual([])
  })

  test('is needed for the list, the drafts and the marks, but not for the page', async () => {
    const browser = createTestBrowser(server)
    for (const path of [LIST_PATH, DRAFTS_PATH, MARKS_PATH, '/api/unknown']) {
      const answer = await browser.open(path)
      expect(answer).toMatchObject({ statusCode: 401, body: 'Sign in first' })
      expect(answer.headers).toMatchObject({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' })
    }
    expect(await browser.open('/')).toMatchObject({ statusCode: 200, body: '<h1>Page</h1>' })
    expect(readAccountAnswer((await browser.open(SESSION_PATH)).body)).toEqual({ outcome: 'sign-in-needed' })
  })

  test('keeps the token of Google and of the session only sealed or as a hash', async () => {
    const { browser } = await signInAs(mia)
    const token = browser.cookies.get(SESSION) ?? ''
    const read = await people.readConnection(await personIdOf(token))
    expect(read).toMatchObject({ outcome: 'read', connection: { sealedToken: expect.stringMatching(/^v1\./) } })
    expect(await people.readSession(token)).toEqual({ outcome: 'missing' })
  })

  test('works again without a new permission, and gives a new session', async () => {
    const { browser } = await signInAs(mia)
    const first = browser.cookies.get(SESSION) ?? ''
    expect(await browser.signIn()).toMatchObject({ headers: { location: '/' } })
    const second = browser.cookies.get(SESSION) ?? ''
    expect(second).not.toBe(first)
    expect(await people.readSession(hashSecret(first))).toEqual({ outcome: 'missing' })
    expect(google.requests.filter(({ query }) => query.prompt === 'consent')).toEqual([])
  })

  test('asks for the permission once more when neither Google nor the database has a lasting one', async () => {
    const { browser } = await signInAs(mia)
    await people.deletePerson(await personIdOf(browser.cookies.get(SESSION)))
    expect(await browser.signIn()).toMatchObject({ headers: { location: '/' } })
    expect(google.requests.filter(({ query }) => query.prompt === 'consent')).toHaveLength(1)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
  })

  test('leaves no person when somebody gives up at the second permission', async () => {
    const { browser } = await signInAs(mia)
    await people.deletePerson(await personIdOf(browser.cookies.get(SESSION)))
    const signIn = vi.spyOn(people, 'signIn')
    const first = await browser.open(SIGN_IN_PATH)
    const second = await browser.open(await browser.allowAtGoogle(first.headers.location ?? ''))
    expect(second.headers.location).toContain('prompt=consent')
    expect(await signIn.mock.results[0]?.value).toEqual({ outcome: 'no-token' })
    google.behavior.errorAtPermission = 'access_denied'
    const refused = await browser.open(await browser.allowAtGoogle(second.headers.location ?? ''))
    expect(refused.headers.location).toBe('/?sign-in=refused-by-person')
    expect(browser.cookies.has(ATTEMPT)).toBe(false)
  })
})

describe('an answer of Google', () => {
  const startAtGoogle = async () => {
    const browser = createTestBrowser(server)
    const started = await browser.open(SIGN_IN_PATH)
    return { browser, returned: await browser.allowAtGoogle(started.headers.location ?? '') }
  }

  test('is accepted once', async () => {
    const { browser, returned } = await startAtGoogle()
    const attempt = browser.cookies.get(ATTEMPT) ?? ''
    expect(await browser.open(returned)).toMatchObject({ headers: { location: '/' } })
    browser.cookies.clear()
    browser.cookies.set(ATTEMPT, attempt)
    const second = await browser.open(returned)
    expect(second.headers.location).toBe('/?sign-in=other-sign-in')
    expect(browser.cookies.has(SESSION)).toBe(false)
  })

  test('is refused in another browser, and still works in the one that started', async () => {
    const { browser, returned } = await startAtGoogle()
    const other = createTestBrowser(server)
    expect((await other.open(returned)).headers.location).toBe('/?sign-in=other-sign-in')
    const withOwnAttempt = createTestBrowser(server)
    await withOwnAttempt.open(SIGN_IN_PATH)
    const refused = await withOwnAttempt.open(returned)
    expect(refused.headers.location).toBe('/?sign-in=other-sign-in')
    expect(withOwnAttempt.cookies.has(ATTEMPT)).toBe(true)
    expect(await browser.open(returned)).toMatchObject({ headers: { location: '/' } })
  })

  test('is refused after more than 5 minutes', async () => {
    const { browser, returned } = await startAtGoogle()
    passMinutes(5.1)
    expect((await browser.open(returned)).headers.location).toBe('/?sign-in=too-late')
  })

  test('that only asks for the headers does nothing', async () => {
    const { browser, returned } = await startAtGoogle()
    const cookie = `${ATTEMPT}=${browser.cookies.get(ATTEMPT)}`
    const asked = await server.inject({
      method: 'HEAD',
      url: returned.replace(PUBLIC_ADDRESS, ''),
      headers: { host: '127.0.0.1:4310', cookie },
    })
    expect(asked.statusCode).toBe(404)
    expect(await browser.open(returned)).toMatchObject({ headers: { location: '/' } })
  })

  test.each([
    `${SIGN_IN_ANSWER_PATH}`,
    `${SIGN_IN_ANSWER_PATH}?state=a&state=b&code=c&code=d`,
    `${SIGN_IN_ANSWER_PATH}?code=c`,
  ])('that is not complete is refused: %s', async (path) => {
    const answer = await createTestBrowser(server).open(path)
    expect(answer.headers.location).toBe('/?sign-in=other-sign-in')
  })
})

describe('somebody who may not sign in', () => {
  test('is not saved, and the permission is withdrawn at Google', async () => {
    const signIn = vi.spyOn(people, 'signIn')
    const { browser, answer } = await signInAs(eve)
    expect(answer.headers.location).toBe('/?sign-in=not-on-the-list')
    expect(browser.cookies.size).toBe(0)
    expect(signIn).not.toHaveBeenCalled()
    expect(google.requests.at(-1)).toMatchObject({ path: '/revoke' })
    expect(reported).toEqual(['A sign-in was refused (not-on-the-list)'])
  })

  test('loses the session when the address is taken from the list', async () => {
    const { browser } = await signInAs(tom)
    const strictServer = createServer({ signInAddresses: ['mia@mail.example'] })
    const answer = await strictServer.inject({
      url: LIST_PATH,
      headers: { host: '127.0.0.1:4310', cookie: `${SESSION}=${browser.cookies.get(SESSION)}` },
    })
    await strictServer.close()
    expect(answer.statusCode).toBe(401)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 401 })
  })

  test('sees a code from the list and never what Google wrote', async () => {
    google.behavior.answers['/token'] = { status: 400, body: { error: 'invalid_grant', secret: 'some-text' } }
    const { answer } = await signInAs(mia)
    expect(answer.headers.location).toBe('/?sign-in=google-problem')
    expect(reported).toEqual(['A sign-in was refused (google-problem, 400 invalid_grant)'])
  })

  test.each(['saveAttempt', 'takeAttempt', 'signIn', 'startSession'] as const)(
    'gets no session when the database fails at %s',
    async (step) => {
      await server.close()
      const reason = 'The database could not be opened (ECONNREFUSED)'
      server = createServer({}, { ...people, [step]: async () => ({ outcome: 'failed', reason }) })
      const { browser, answer } = await signInAs(mia)
      expect(answer.headers.location).toBe('/?sign-in=server-problem')
      expect(browser.cookies.has(SESSION)).toBe(false)
      expect(reported).toEqual([`A sign-in was refused (server-problem, ${reason})`])
    },
  )
})

describe('a session', () => {
  test('ends on the server when the person signs out', async () => {
    const { browser } = await signInAs(mia)
    const token = browser.cookies.get(SESSION) ?? ''
    const answer = await browser.send(SIGN_OUT_PATH, { method: 'POST' })
    expect(readAccountAnswer(answer.body)).toEqual({ outcome: 'sign-in-needed' })
    expect(browser.cookies.size).toBe(0)
    browser.cookies.set(SESSION, token)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 401 })
  })

  test('ends after one hour without use, and is then removed', async () => {
    const { browser } = await signInAs(mia)
    passMinutes(59)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
    passMinutes(59)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
    passMinutes(60)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 401 })
    expect(await people.readSession(hashSecret(browser.cookies.get(SESSION) ?? ''))).toEqual({ outcome: 'missing' })
  })

  test('ends after 8 hours, also when it was always used', async () => {
    const { browser } = await signInAs(mia)
    for (let used = 0; used < 9; used += 1) {
      passMinutes(50)
      expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
    }
    passMinutes(30)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 401 })
  })

  test('is not kept alive by a request that is refused', async () => {
    const { browser } = await signInAs(mia)
    const readSession = vi.spyOn(people, 'readSession')
    await browser.send(SIGN_OUT_PATH, { method: 'POST', headers: { origin: 'https://attacker.example' } })
    expect(readSession).not.toHaveBeenCalled()
  })

  test('that cannot be read is a failure and not a sign-out', async () => {
    const { browser } = await signInAs(mia)
    const reason = 'The database could not be opened (ECONNREFUSED)'
    const token = browser.cookies.get(SESSION)
    const brokenServer = createServer({}, { ...people, readSession: async () => ({ outcome: 'failed', reason }) })
    for (const url of [LIST_PATH, SESSION_PATH]) {
      const answer = await brokenServer.inject({
        url,
        headers: { host: '127.0.0.1:4310', cookie: `${SESSION}=${token}` },
      })
      expect(answer).toMatchObject({ statusCode: 500 })
      expect(answer.headers).toMatchObject({ 'x-content-type-options': 'nosniff' })
    }
    await brokenServer.close()
    expect(reported).toEqual([
      `${LIST_PATH} could not be answered (${reason})`,
      `${SESSION_PATH} could not be answered (${reason})`,
    ])
  })
})

test('an internal error at an https address is reported, and is not a refusal of the address', async () => {
  const { browser } = await signInAs(mia)
  const cookie = `${SESSION}=${browser.cookies.get(SESSION)}`
  const storeOf: People['storeOf'] = (personId) => ({
    ...people.storeOf(personId),
    readMarks: () => Promise.reject(Object.assign(new Error('When is the visit?'), { code: 'EACCES' })),
  })
  const publicServer = createServer({ publicAddress: 'https://requests.firm.example' }, { ...people, storeOf })
  const ask = (url: string, host: string) => publicServer.inject({ url, headers: { host, cookie } })
  const answer = await ask(MARKS_PATH, 'requests.firm.example')
  expect(answer).toMatchObject({ statusCode: 500, body: 'The page could not answer. The terminal shows the reason' })
  expect(await ask(MARKS_PATH, '127.0.0.1:4310')).toMatchObject({ statusCode: 403 })
  expect(await ask('/%zz', 'requests.firm.example')).toMatchObject({ statusCode: 401 })
  expect(reported).toEqual([`${MARKS_PATH} could not be answered (EACCES)`])
  await publicServer.close()
})

test('a request that expects something special is refused at an https address like everywhere', async () => {
  const publicServer = createServer({ publicAddress: 'https://requests.firm.example' })
  await publicServer.listen({ port: 0, host: '127.0.0.1' })
  const { port } = publicServer.server.address() as AddressInfo
  const askWithExpectation = (host: string) =>
    new Promise<number | undefined>((resolve, reject) => {
      get({ port, host: '127.0.0.1', path: LIST_PATH, headers: { host, expect: 'something' } }, (response) =>
        resolve(response.resume().statusCode),
      ).on('error', reject)
    })
  expect(await askWithExpectation('requests.firm.example')).toBe(417)
  expect(await askWithExpectation('127.0.0.1')).toBe(403)
  await publicServer.close()
})

describe('two people', () => {
  const fillMailbox = async (sessionToken: string | undefined, account: typeof mia) => {
    const personId = await personIdOf(sessionToken)
    await people.storeOf(personId).saveThreads(account.threads, STARTED_AT)
    const threadIds = account.threads.map(({ id }) => id)
    await people.saveLastFetch(personId, {
      fetchedAt: STARTED_AT,
      query: 'label:"Clients"',
      label: 'Clients',
      threadIds,
    })
  }

  const readList = async ({ open }: ReturnType<typeof createTestBrowser>) => {
    const list = readPageList((await open(LIST_PATH)).body)
    if (list === null) throw new Error('No list')
    return list
  }

  const readMarks = async ({ open }: ReturnType<typeof createTestBrowser>) => {
    const { statusCode, body } = await open(MARKS_PATH)
    const loaded = readLoadedMarks({ status: statusCode, text: body })
    return loaded.outcome === 'read' ? loaded.marks : loaded
  }

  test('see only their own questions, drafts and marks, at the same moment', async () => {
    const [ofMia, ofTom] = [await signInAs(mia), await signInAs(tom)]
    await fillMailbox(ofMia.browser.cookies.get(SESSION), mia)
    await fillMailbox(ofTom.browser.cookies.get(SESSION), tom)
    const [listOfMia, listOfTom] = await Promise.all([readList(ofMia.browser), readList(ofTom.browser)])
    expect(listOfMia).toMatchObject({
      mailboxName: 'Gmail of mia@mail.example, label Clients',
      isOwnMail: true,
      threadCount: 1,
      items: [{ quote: 'When is the visit of mia?' }],
    })
    expect(listOfTom).toMatchObject({ threadCount: 1, items: [{ quote: 'When is the visit of tom?' }] })

    const [questionOfMia] = listOfMia.items
    const mark = writeMarkWish({ questionId: questionOfMia?.id ?? '', mark: { kind: 'answered' }, seenVersion: 0 })
    const change = { method: 'PUT' as const, body: mark.body }
    expect(await ofTom.browser.send(MARKS_PATH, change)).toMatchObject({ statusCode: 404 })
    expect(await ofMia.browser.send(MARKS_PATH, change)).toMatchObject({ statusCode: 200 })
    expect(Object.keys(await readMarks(ofMia.browser))).toEqual([questionOfMia?.id])
    expect(await readMarks(ofTom.browser)).toEqual({})

    const draft = { nextStep: 'person' as const, messages: [], sources: [], reason: 'It needs a promise' }
    const storeOfMia = people.storeOf(await personIdOf(ofMia.browser.cookies.get(SESSION)))
    await storeOfMia.saveDraft({ requestId: questionOfMia?.id ?? '', ...draft }, STARTED_AT)
    expect((await ofMia.browser.open(DRAFTS_PATH)).body).toContain('It needs a promise')
    expect((await ofTom.browser.open(DRAFTS_PATH)).body).not.toContain('It needs a promise')
  })

  test('can use the same browser one after the other', async () => {
    const { browser } = await signInAs(mia)
    await fillMailbox(browser.cookies.get(SESSION), mia)
    google.behavior.account = tom
    await browser.signIn()
    expect(await readList(browser)).toMatchObject({ threadCount: 0, items: [] })
  })

  test('have colleagues only by the setting', async () => {
    const askedByColleague = makeCase('colleague', 'direct', 'Visit', [
      {
        day: '2026-11-02',
        from: { name: 'Tom', address: 'tom@firm.example' },
        to: [{ name: 'Mia', address: mia.address, isOwn: true }],
        body: 'When is the visit?',
      },
    ]).thread
    const { browser } = await signInAs(mia)
    await fillMailbox(browser.cookies.get(SESSION), { ...mia, threads: [askedByColleague] })
    expect((await readList(browser)).items).toHaveLength(1)
    const serverOfFirm = createServer({ firmDomain: 'firm.example' })
    const answer = await serverOfFirm.inject({
      url: LIST_PATH,
      headers: { host: '127.0.0.1:4310', cookie: `${SESSION}=${browser.cookies.get(SESSION)}` },
    })
    await serverOfFirm.close()
    expect(readPageList(answer.body)?.items).toEqual([])
  })
})

describe('a change', () => {
  test.each([
    ['another origin', { origin: 'https://attacker.example' }, 403],
    ['a page of the same firm', { 'sec-fetch-site': 'same-site' }, 403],
    ['a form', { 'content-type': 'application/x-www-form-urlencoded' }, 415],
  ])('that comes from %s is refused', async (_name, headers, status) => {
    const { browser } = await signInAs(mia)
    const answer = await browser.send(SIGN_OUT_PATH, { method: 'POST', headers })
    expect(answer.statusCode).toBe(status)
    expect(answer.headers['content-security-policy']).toBe(SECURITY_HEADERS['Content-Security-Policy'])
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
  })
})
