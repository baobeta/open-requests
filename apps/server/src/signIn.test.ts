import { get } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { readAccountAnswer } from '@open-requests/core/accountMessages'
import { makeCase } from '@open-requests/core/case'
import {
  ACCOUNT_PATH,
  DRAFTS_PATH,
  FETCH_PATH,
  LIST_PATH,
  MARKS_PATH,
  SECURITY_HEADERS,
  SESSION_PATH,
  SHOWN_PERSON_HEADER,
  SIGN_IN_ANSWER_PATH,
  SIGN_IN_PATH,
  SIGN_OUT_PATH,
} from '@open-requests/core/localServer'
import { readLoadedMarks, writeMarkWish } from '@open-requests/core/markMessages'
import { readPageList } from '@open-requests/core/pageList'
import type { FakeGoogle } from '@open-requests/gmail/fakeGoogle'
import { hashSecret } from '@open-requests/store/hashes'
import type { People } from '@open-requests/store/people'
import { createTestBrowser, PUBLIC_ADDRESS, type TestBrowser } from './testBrowser.ts'
import {
  ATTEMPT,
  eve,
  mia,
  openTestWorld,
  PAGE,
  readAccount,
  readList,
  SESSION,
  STARTED_AT,
  tom,
  waitForFetch,
  type TestWorld,
} from './testWorld.ts'

let world: TestWorld
let people: People
let google: FakeGoogle
let reported: string[]

beforeEach(async () => {
  world = await openTestWorld()
  ;({ people, google, reported } = world)
})

afterEach(() => world.close())

describe('a sign-in', () => {
  test('ends at the page with a session that a script cannot read', async () => {
    const { browser, answer } = await world.signInAs(mia)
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
    const browser = createTestBrowser(world.server)
    for (const path of [LIST_PATH, DRAFTS_PATH, MARKS_PATH, '/api/unknown']) {
      const answer = await browser.open(path)
      expect(answer).toMatchObject({ statusCode: 401, body: 'Sign in first' })
      expect(answer.headers).toMatchObject({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' })
    }
    expect(await browser.open('/')).toMatchObject({ statusCode: 200, body: PAGE })
    expect(readAccountAnswer((await browser.open(SESSION_PATH)).body)).toEqual({
      outcome: 'sign-in-needed',
      emailUse: { label: 'Clients', checkEveryMinutes: 15, keepEmailsDays: 90, isSentToClaude: false },
    })
  })

  test('cannot be started by a page of somebody else', async () => {
    const saveAttempt = vi.spyOn(people, 'saveAttempt')
    const askAs = (fetchSite: string) =>
      world.server.inject({
        url: SIGN_IN_PATH,
        headers: { host: '127.0.0.1:4310', 'sec-fetch-site': fetchSite },
      })
    for (const fetchSite of ['cross-site', 'same-site']) {
      const answer = await askAs(fetchSite)
      expect(answer).toMatchObject({ statusCode: 403, cookies: [] })
    }
    expect(saveAttempt).not.toHaveBeenCalled()
    expect(await askAs('same-origin')).toMatchObject({ statusCode: 302 })
  })

  test('keeps the token of Google and of the session only sealed or as a hash', async () => {
    const { browser } = await world.signInAs(mia)
    const token = browser.cookies.get(SESSION) ?? ''
    const read = await people.readConnection(await world.personIdOf(browser))
    expect(read).toMatchObject({ outcome: 'read', connection: { sealedToken: expect.stringMatching(/^v1\./) } })
    expect(await people.readSession(token)).toEqual({ outcome: 'missing' })
  })

  test('works again without a new permission, and gives a new session', async () => {
    const { browser } = await world.signInAs(mia)
    const first = browser.cookies.get(SESSION) ?? ''
    expect(await browser.signIn()).toMatchObject({ headers: { location: '/' } })
    const second = browser.cookies.get(SESSION) ?? ''
    expect(second).not.toBe(first)
    expect(await people.readSession(hashSecret(first))).toEqual({ outcome: 'missing' })
    expect(google.requests.filter(({ query }) => query.prompt === 'consent')).toEqual([])
  })

  test('asks for the permission once more when neither Google nor the database has a lasting one', async () => {
    const { browser } = await world.signInAs(mia)
    await people.deletePerson(await world.personIdOf(browser))
    expect(await browser.signIn()).toMatchObject({ headers: { location: '/' } })
    expect(google.requests.filter(({ query }) => query.prompt === 'consent')).toHaveLength(1)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
  })

  test('leaves no person when somebody gives up at the second permission', async () => {
    const { browser } = await world.signInAs(mia)
    await people.deletePerson(await world.personIdOf(browser))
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
    const browser = createTestBrowser(world.server)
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
    const other = createTestBrowser(world.server)
    expect((await other.open(returned)).headers.location).toBe('/?sign-in=other-sign-in')
    const withOwnAttempt = createTestBrowser(world.server)
    await withOwnAttempt.open(SIGN_IN_PATH)
    const refused = await withOwnAttempt.open(returned)
    expect(refused.headers.location).toBe('/?sign-in=other-sign-in')
    expect(withOwnAttempt.cookies.has(ATTEMPT)).toBe(true)
    expect(await browser.open(returned)).toMatchObject({ headers: { location: '/' } })
  })

  test('is refused after more than 5 minutes', async () => {
    const { browser, returned } = await startAtGoogle()
    world.passMinutes(5.1)
    expect((await browser.open(returned)).headers.location).toBe('/?sign-in=too-late')
  })

  test('that only asks for the headers does nothing', async () => {
    const { browser, returned } = await startAtGoogle()
    const cookie = `${ATTEMPT}=${browser.cookies.get(ATTEMPT)}`
    const asked = await world.server.inject({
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
    const answer = await createTestBrowser(world.server).open(path)
    expect(answer.headers.location).toBe('/?sign-in=other-sign-in')
  })
})

describe('somebody who may not sign in', () => {
  test('is not saved, and the permission is withdrawn at Google', async () => {
    const signIn = vi.spyOn(people, 'signIn')
    const { browser, answer } = await world.signInAs(eve)
    expect(answer.headers.location).toBe('/?sign-in=not-on-the-list')
    expect(browser.cookies.size).toBe(0)
    expect(signIn).not.toHaveBeenCalled()
    expect(google.requests.at(-1)).toMatchObject({ path: '/revoke' })
    expect(reported).toEqual(['A sign-in was refused (not-on-the-list)'])
  })

  test('loses the session when the address is taken from the list', async () => {
    const { browser } = await world.signInAs(tom)
    const strictServer = world.createServer({ signInAddresses: ['mia@mail.example'] })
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
    const { answer } = await world.signInAs(mia)
    expect(answer.headers.location).toBe('/?sign-in=google-problem')
    expect(reported).toEqual(['A sign-in was refused (google-problem, 400 invalid_grant)'])
  })

  test.each([
    ['saveAttempt', 0, ''],
    ['takeAttempt', 0, ''],
    ['signIn', 1, ''],
    ['endSession', 1, '&permission=ended'],
    ['startSession', 1, '&permission=ended'],
  ] as const)(
    'gets no session when the database fails at %s, and Google keeps no permission that nobody uses',
    async (step, withdrawals, permission) => {
      await world.server.close()
      const reason = 'The database could not be opened (ECONNREFUSED)'
      world.server = world.createServer({}, { ...people, [step]: async () => ({ outcome: 'failed', reason }) })
      google.behavior.account = mia
      const browser = createTestBrowser(world.server)
      if (step === 'endSession') browser.cookies.set(SESSION, 'some-old-session')
      const answer = await browser.signIn()
      expect(answer.headers.location).toBe(`/?sign-in=server-problem${permission}`)
      expect(answer.cookies.filter(({ name, value }) => name === SESSION && value !== '')).toEqual([])
      expect(google.requests.filter(({ path }) => path === '/revoke')).toHaveLength(withdrawals)
      expect(reported).toEqual([`A sign-in was refused (server-problem, ${reason})`])
    },
  )
})

describe('a permission that ended at Google', () => {
  const withoutGmail = { givenScopes: ['openid', 'email'] }

  test('because the person signed in again without Gmail, is told in the page and in an open session', async () => {
    const { browser } = await world.signInAs(mia)
    await waitForFetch(browser)
    Object.assign(google.behavior, withoutGmail)
    const answer = await browser.signIn()
    expect(answer.headers.location).toBe('/?sign-in=no-gmail-permission&permission=ended')
    expect((await readAccount(browser)).mailbox).toMatchObject({ needsSignIn: true, fetchedAt: STARTED_AT })
  })

  test('is not told to somebody who never had one here', async () => {
    Object.assign(google.behavior, withoutGmail)
    expect((await world.signInAs(mia)).answer.headers.location).toBe('/?sign-in=no-gmail-permission')
  })

  test('but could not be withdrawn, is told with the way to remove it, and an earlier one keeps working', async () => {
    const { browser } = await world.signInAs(mia)
    await waitForFetch(browser)
    Object.assign(google.behavior, withoutGmail)
    google.behavior.answers['/revoke'] = { status: 503, body: {} }
    const answer = await browser.signIn()
    expect(answer.headers.location).toBe('/?sign-in=no-gmail-permission&permission=stays')
    expect((await readAccount(browser)).mailbox).toMatchObject({ needsSignIn: false })
    expect(reported).toEqual([
      expect.stringMatching(/no-gmail-permission, the permission stays at Google .*google.com\/permissions, 503/),
    ])
  })

  test('is reported when the database could not remember it', async () => {
    const reason = 'The database could not be opened (ECONNREFUSED)'
    vi.spyOn(people, 'requireSignIn').mockResolvedValueOnce({ outcome: 'failed', reason })
    Object.assign(google.behavior, withoutGmail)
    await world.signInAs(mia)
    expect(reported).toEqual([
      `The next fetch of a person will fail, because the permission at Google has ended (${reason})`,
      'A sign-in was refused (no-gmail-permission)',
    ])
  })
})

describe('a session', () => {
  test('ends on the server when the person signs out', async () => {
    const { browser } = await world.signInAs(mia)
    const token = browser.cookies.get(SESSION) ?? ''
    const answer = await browser.send(SIGN_OUT_PATH, { method: 'POST' })
    expect(readAccountAnswer(answer.body)).toEqual({
      outcome: 'sign-in-needed',
      emailUse: { label: 'Clients', checkEveryMinutes: 15, keepEmailsDays: 90, isSentToClaude: false },
    })
    expect(browser.cookies.size).toBe(0)
    browser.cookies.set(SESSION, token)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 401 })
  })

  test('ends after one hour without use, and is then removed', async () => {
    const { browser } = await world.signInAs(mia)
    world.passMinutes(59)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
    world.passMinutes(59)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
    world.passMinutes(60)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 401 })
    expect(await people.readSession(hashSecret(browser.cookies.get(SESSION) ?? ''))).toEqual({ outcome: 'missing' })
  })

  test('ends after 8 hours, also when it was always used', async () => {
    const { browser } = await world.signInAs(mia)
    for (let used = 0; used < 9; used += 1) {
      world.passMinutes(50)
      expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
    }
    world.passMinutes(30)
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 401 })
  })

  test('is not kept alive by a request that is refused', async () => {
    const { browser } = await world.signInAs(mia)
    const readSession = vi.spyOn(people, 'readSession')
    await browser.send(SIGN_OUT_PATH, { method: 'POST', headers: { origin: 'https://attacker.example' } })
    expect(readSession).not.toHaveBeenCalled()
  })

  test('stays, with its cookie, when the server could not end it', async () => {
    const { browser } = await world.signInAs(mia)
    vi.spyOn(people, 'endSession').mockResolvedValueOnce({ outcome: 'failed', reason: 'The disk is full' })
    const answer = await browser.send(SIGN_OUT_PATH, { method: 'POST' })
    expect(answer).toMatchObject({ statusCode: 500, cookies: [] })
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
    expect(reported).toEqual([`${SIGN_OUT_PATH} could not be answered (The disk is full)`])
  })

  test.each([
    ['endSession', 61],
    ['touchSession', 30],
  ] as const)('whose change is not saved at %s is a failure and not a sign-out', async (step, minutes) => {
    const { browser } = await world.signInAs(mia)
    await waitForFetch(browser)
    world.passMinutes(minutes)
    vi.spyOn(people, step).mockResolvedValue({ outcome: 'failed', reason: 'The disk is full' })
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 500 })
    expect(reported).toEqual([`${LIST_PATH} could not be answered (The disk is full)`])
  })

  test('that cannot be read is a failure and not a sign-out', async () => {
    const { browser } = await world.signInAs(mia)
    const reason = 'The database could not be opened (ECONNREFUSED)'
    const token = browser.cookies.get(SESSION)
    const brokenServer = world.createServer({}, { ...people, readSession: async () => ({ outcome: 'failed', reason }) })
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

test('an https address asks browsers to stay with https, and an address on this computer does not', async () => {
  const server = world.createServer({ publicAddress: 'https://requests.firm.example' })
  const answer = await server.inject({ url: '/', headers: { host: 'requests.firm.example' } })
  expect(answer.headers['strict-transport-security']).toBe('max-age=31536000')
  expect((await createTestBrowser(world.server).open('/')).headers).not.toHaveProperty('strict-transport-security')
  await server.close()
})

test('an internal error at an https address is reported, and is not a refusal of the address', async () => {
  const { browser } = await world.signInAs(mia)
  const cookie = `${SESSION}=${browser.cookies.get(SESSION)}`
  const storeOf: People['storeOf'] = (personId) => ({
    ...people.storeOf(personId),
    readMarks: () => Promise.reject(Object.assign(new Error('When is the visit?'), { code: 'EACCES' })),
  })
  const publicServer = world.createServer({ publicAddress: 'https://requests.firm.example' }, { ...people, storeOf })
  const ask = (url: string, host: string) => publicServer.inject({ url, headers: { host, cookie } })
  const answer = await ask(MARKS_PATH, 'requests.firm.example')
  expect(answer).toMatchObject({
    statusCode: 500,
    body: 'This tool could not answer. Try again, or tell the person who runs it',
  })
  expect(await ask(MARKS_PATH, '127.0.0.1:4310')).toMatchObject({ statusCode: 403 })
  expect(await ask('/%zz', 'requests.firm.example')).toMatchObject({ statusCode: 401 })
  expect(reported).toEqual([`${MARKS_PATH} could not be answered (EACCES)`])
  await publicServer.close()
})

test('a request that expects something special is refused at an https address like everywhere', async () => {
  const publicServer = world.createServer({ publicAddress: 'https://requests.firm.example' })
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
  const signInAndFetch = async (account: typeof mia): Promise<TestBrowser> => {
    const { browser } = await world.signInAs(account)
    await waitForFetch(browser)
    return browser
  }

  const readMarks = async ({ open }: TestBrowser) => {
    const { statusCode, body } = await open(MARKS_PATH)
    const loaded = readLoadedMarks({ status: statusCode, text: body }, true)
    return loaded.outcome === 'read' ? loaded.marks : loaded
  }

  test('see only their own questions, drafts and marks, at the same moment', async () => {
    const ofMia = await signInAndFetch(mia)
    const ofTom = await signInAndFetch(tom)
    const [listOfMia, listOfTom] = await Promise.all([readList(ofMia), readList(ofTom)])
    expect(listOfMia).toMatchObject({
      mailboxName: 'Gmail of mia@mail.example, label Clients',
      ownMail: { label: 'Clients', fetchedAt: STARTED_AT, leftOutCount: 0, withoutTextCount: 0, keepEmailsDays: 90 },
      threadCount: 1,
      items: [{ quote: 'When is the visit of mia?' }],
    })
    expect(listOfTom).toMatchObject({ threadCount: 1, items: [{ quote: 'When is the visit of tom?' }] })

    const [questionOfMia] = listOfMia.items
    const questionId = questionOfMia?.id ?? ''
    const { body } = writeMarkWish({ questionId, mark: { kind: 'answered' }, seenVersion: 0 })
    expect(await ofTom.send(MARKS_PATH, { method: 'PUT', body })).toMatchObject({ statusCode: 404 })
    expect(await ofMia.send(MARKS_PATH, { method: 'PUT', body })).toMatchObject({ statusCode: 200 })
    expect(Object.keys(await readMarks(ofMia))).toEqual([questionId])
    expect(await readMarks(ofTom)).toEqual({})

    const draft = { nextStep: 'person' as const, messages: [], sources: [], reason: 'It needs a promise' }
    await people.storeOf(await world.personIdOf(ofMia)).saveDraft({ requestId: questionId, ...draft }, STARTED_AT)
    expect((await ofMia.open(DRAFTS_PATH)).body).toContain('It needs a promise')
    expect((await ofTom.open(DRAFTS_PATH)).body).not.toContain('It needs a promise')
  })

  test('can use the same browser one after the other', async () => {
    const browser = await signInAndFetch(mia)
    google.behavior.account = tom
    await browser.signIn()
    await waitForFetch(browser)
    expect(await readList(browser)).toMatchObject({ threadCount: 1, items: [{ quote: 'When is the visit of tom?' }] })
  })

  describe('in two windows of one browser, which share the session', () => {
    const openWindowOfMiaWithSessionOfTom = async () => {
      const windowOfMia = await signInAndFetch(mia)
      const [question] = (await readList(windowOfMia)).items
      const windowOfTom = await signInAndFetch(tom)
      windowOfMia.cookies.set(SESSION, windowOfTom.cookies.get(SESSION) ?? '')
      const { body } = writeMarkWish({ questionId: question?.id ?? '', mark: { kind: 'answered' }, seenVersion: 0 })
      return { windowOfMia, windowOfTom, body }
    }

    test.each([
      ['PUT', MARKS_PATH],
      ['DELETE', MARKS_PATH],
      ['POST', FETCH_PATH],
      ['POST', SIGN_OUT_PATH],
      ['DELETE', ACCOUNT_PATH],
    ] as const)('%s %s of the window that shows the other person does nothing', async (method, path) => {
      const { windowOfMia, windowOfTom, body } = await openWindowOfMiaWithSessionOfTom()
      const requestsBefore = google.requests.length
      const answer = await windowOfMia.send(path, { method, body })
      expect(answer).toMatchObject({ statusCode: 409, body: 'Somebody else signed in in this browser' })
      expect(google.requests).toHaveLength(requestsBefore)
      expect((await readAccount(windowOfTom)).address).toBe(tom.address)
      expect((await readList(windowOfTom)).items).toHaveLength(1)
      expect(await readMarks(windowOfTom)).toEqual({})
      expect(reported).toEqual([])
    })

    test('the list of one is never read as the list of the other', async () => {
      const { windowOfMia } = await openWindowOfMiaWithSessionOfTom()
      const personId = await world.personIdOf(await signInAndFetch(mia))
      for (const url of [LIST_PATH, DRAFTS_PATH, MARKS_PATH]) {
        const headers = {
          host: '127.0.0.1:4310',
          cookie: `${SESSION}=${windowOfMia.cookies.get(SESSION)}`,
          [SHOWN_PERSON_HEADER]: personId,
        }
        expect(await world.server.inject({ url, headers })).toMatchObject({ statusCode: 409 })
      }
    })

    test('the window works again as soon as it shows the person who is signed in', async () => {
      const { windowOfMia } = await openWindowOfMiaWithSessionOfTom()
      await windowOfMia.showPersonOfSession()
      expect(await windowOfMia.send(SIGN_OUT_PATH, { method: 'POST' })).toMatchObject({ statusCode: 200 })
    })
  })

  test('a change without the person that the page shows is refused', async () => {
    const browser = await signInAndFetch(mia)
    const answer = await browser.send(ACCOUNT_PATH, { method: 'DELETE', headers: { [SHOWN_PERSON_HEADER]: '' } })
    expect(answer).toMatchObject({ statusCode: 409 })
    expect((await readList(browser)).items).toHaveLength(1)
  })

  test('have colleagues only by the setting', async () => {
    const { thread } = makeCase('colleague', 'direct', 'Visit', [
      {
        day: '2026-11-02',
        from: { name: 'Tom', address: 'tom@firm.example' },
        to: [{ name: 'Mia', address: mia.address }],
        body: 'When is the visit?',
      },
    ])
    const browser = await signInAndFetch({ ...mia, threads: [thread] })
    expect((await readList(browser)).items).toHaveLength(1)
    const serverOfFirm = world.createServer({ firmDomain: 'firm.example' })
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
    const { browser } = await world.signInAs(mia)
    const answer = await browser.send(SIGN_OUT_PATH, { method: 'POST', headers })
    expect(answer.statusCode).toBe(status)
    expect(answer.headers['content-security-policy']).toBe(SECURITY_HEADERS['Content-Security-Policy'])
    expect(await browser.open(LIST_PATH)).toMatchObject({ statusCode: 200 })
  })
})
