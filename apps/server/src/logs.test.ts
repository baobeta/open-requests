import { connect, type AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, test } from 'vite-plus/test'
import { FETCH_PATH, LIST_PATH, MARKS_PATH, SIGN_IN_ANSWER_PATH } from '@open-requests/core/localServer'
import { useAndRelease } from '@open-requests/store/openDatabase'
import { mark } from '@open-requests/store/tables'
import { breakTable } from '@open-requests/sync/testMailbox'
import { startServer } from './pageServer.ts'
import { createTestBrowser } from './testBrowser.ts'
import { eve, mia, openTestWorld, SESSION, waitForFetch, type TestWorld } from './testWorld.ts'

const SECRET = 'marked-secret'
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/
const HOST = { host: '127.0.0.1:4310' }
const PARTS_OF_A_REQUEST = [
  'level',
  'time',
  'requestId',
  'event',
  'method',
  'route',
  'status',
  'durationInMilliseconds',
]
const PARTS_OF_A_REPORT = ['level', 'time', 'requestId', 'event', 'text']

type Entry = { event: string; requestId?: string; route?: string; status?: number; text?: string }

let world: TestWorld
beforeEach(async () => {
  world = await openTestWorld()
})
afterEach(() => world.close())

const readEntries = (): Entry[] => world.logged.map((line) => JSON.parse(line))
const readReports = () => readEntries().filter(({ event }) => event === 'report')

const markedAccount = {
  ...mia,
  subject: `${SECRET}-subject`,
  threads: mia.threads.map((thread) => ({
    ...thread,
    emails: thread.emails.map((email) => ({ ...email, subject: SECRET, body: `When is ${SECRET}?` })),
  })),
}

const readErrorOfDatabase = async (): Promise<string> => {
  const opened = await world.database.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  const values = {
    questionKey: SECRET,
    questionId: SECRET,
    kind: 'answered' as const,
    version: 1,
    changedAt: new Date(),
  }
  return useAndRelease(opened, async (queries) =>
    queries
      .insert(mark)
      .values({ ...values, mailboxId: SECRET })
      .then(
        () => 'No error',
        (error: unknown) => String(error),
      ),
  )
}

const expectNoSecret = (...more: string[]) => {
  expect(world.logged.length).toBeGreaterThan(0)
  for (const secret of [SECRET, encodeURIComponent('@'), '@', ...more])
    expect(world.logged.filter((line) => line.includes(secret))).toEqual([])
}

test('each request is one line with its method, its route, its status, its time and an id', async () => {
  const answer = await world.server.inject({ url: `${LIST_PATH}?name=${SECRET}`, headers: HOST })
  expect(answer.statusCode).toBe(401)
  expect(readEntries()).toEqual([
    {
      level: 'info',
      time: expect.any(String),
      requestId: expect.stringMatching(UUID),
      event: 'request',
      method: 'GET',
      route: LIST_PATH,
      status: 401,
      durationInMilliseconds: expect.any(Number),
    },
  ])
})

test('an address that nobody knows is not repeated in the log', async () => {
  for (const url of [`/${SECRET}`, `/api/${SECRET}`, `/%zz${SECRET}`, `/${SECRET.repeat(100)}`])
    await world.server.inject({ url, headers: HOST })
  expect(readEntries()).toHaveLength(4)
  expect(readEntries().filter(({ route = '' }) => !['An unknown address', '/*'].includes(route))).toEqual([])
  expectNoSecret()
})

test('nothing that a person sends reaches the log', async () => {
  const { browser } = await world.signInAs(markedAccount)
  await waitForFetch(browser)
  const session = browser.cookies.get(SESSION) ?? ''
  browser.cookies.set(SECRET, SECRET)
  const headers = { 'x-secret': SECRET, referer: `http://${SECRET}`, 'user-agent': SECRET, authorization: SECRET }
  const body = JSON.stringify({ questionId: SECRET, question: SECRET, kind: SECRET })
  await browser.open(`${LIST_PATH}?name=${SECRET}`)
  await browser.send(MARKS_PATH, { method: 'PUT', body, headers })
  await browser.send(MARKS_PATH, { method: 'PUT', body: `{${SECRET}`, headers })
  await browser.send(`${FETCH_PATH}?name=${SECRET}`, { method: 'POST', headers })
  await browser.open(`${SIGN_IN_ANSWER_PATH}?code=${SECRET}&state=${SECRET}&error=${SECRET}`)
  await browser.send('/', { method: 'PUT', headers: { origin: `http://${SECRET}`, host: SECRET } })
  expectNoSecret(session)
  const partsOfEntries = readEntries().map((entry) => Object.keys(entry).join())
  expect(new Set(partsOfEntries)).toEqual(new Set([PARTS_OF_A_REQUEST.join(), PARTS_OF_A_REPORT.join()]))
})

describe('a failure of the database', () => {
  test('while somebody signs in is a kind with the id of the request, and holds no address', async () => {
    await breakTable(world.database, 'person')
    const { answer } = await world.signInAs(markedAccount)
    expect(answer.headers.location).toContain('server-problem')
    expect(readReports().at(-1)).toMatchObject({
      requestId: expect.stringMatching(UUID),
      text: expect.stringMatching(/^A sign-in was refused \(server-problem/),
    })
    expectNoSecret()
  })

  test('while a mark is read is a kind with the same id as the line of the request', async () => {
    const { browser } = await world.signInAs(markedAccount)
    await waitForFetch(browser)
    await breakTable(world.database, 'mark')
    expect(await readErrorOfDatabase()).toContain(SECRET)
    await browser.open(`${MARKS_PATH}?name=${SECRET}`)
    const [report] = readReports()
    const requests = readEntries().filter(({ requestId }) => requestId === report?.requestId)
    expect(report?.text).toContain(MARKS_PATH)
    expect(requests).toMatchObject([{ event: 'report' }, { event: 'request', route: MARKS_PATH }])
    expectNoSecret()
  })

  test('that no part of the program expected is only a kind too', async () => {
    const { browser } = await world.signInAs(markedAccount)
    const errorOfDatabase = Object.assign(new Error(`Failed query: ${SECRET}`), { params: [SECRET], query: SECRET })
    const people = {
      ...world.people,
      readConnection: () => Promise.reject(errorOfDatabase),
      readMailbox: () => Promise.reject(errorOfDatabase),
    }
    const server = world.createServer({}, people)
    const visitor = createTestBrowser(server)
    visitor.cookies.set(SESSION, browser.cookies.get(SESSION) ?? '')
    expect((await visitor.open(LIST_PATH)).statusCode).toBe(500)
    await server.close()
    expect(readReports()).toMatchObject([
      { requestId: expect.stringMatching(UUID), text: `${LIST_PATH} could not be answered (Error)` },
    ])
    expectNoSecret()
  })
})

describe('a failure of Google', () => {
  test('in the answer to a code is a kind, without the words of Google', async () => {
    world.google.behavior.answers['/token'] = {
      status: 400,
      body: { error: SECRET, error_description: SECRET, refresh_token: SECRET },
    }
    await world.signInAs(markedAccount)
    expect(readReports()).toMatchObject([
      { requestId: expect.stringMatching(UUID), text: expect.stringContaining('google-problem') },
    ])
    expectNoSecret()
  })

  test.each([
    ['is not signed by Google', (token: string) => `${token.slice(0, -4)}AAAA`],
    ['cannot be read', (token: string) => `${SECRET}.${token}`],
    ['is only words', () => SECRET],
  ])('with a proof of identity that %s holds nothing of that proof', async (_name, changeIdentityToken) => {
    let identityToken = ''
    world.google.behavior.changeIdentityToken = (token) => {
      identityToken = changeIdentityToken(token)
      return identityToken
    }
    await world.signInAs(markedAccount)
    expect(readReports()).toHaveLength(1)
    expectNoSecret(...identityToken.split('.').map((part) => part.slice(0, 20)))
  })

  test('while the emails are checked is a kind without the name of the person', async () => {
    const { browser } = await world.signInAs(markedAccount)
    await waitForFetch(browser)
    world.google.behavior.answers['/token'] = { status: 500, body: { error: SECRET } }
    world.passMinutes(10)
    await browser.send(FETCH_PATH, { method: 'POST' })
    await expect.poll(() => readReports().length, { timeout: 10_000 }).toBe(1)
    expectNoSecret()
  })
})

test('somebody who is not on the list is refused without a trace of the address', async () => {
  await world.signInAs(eve)
  expect(readReports()).toHaveLength(1)
  expectNoSecret(eve.subject, eve.address)
})

test('a request that breaks the rules of HTTP is one line without its words', async () => {
  expect(await startServer(world.server, 0)).toEqual({ outcome: 'started' })
  const { port } = world.server.server.address() as AddressInfo
  const sendRaw = (text: string) =>
    new Promise((resolve) => {
      connect(port, '127.0.0.1')
        .on('close', resolve)
        .on('data', () => {})
        .end(text)
    })
  await sendRaw(`${SECRET} / HTTP/1.1\r\n\r\n`)
  await sendRaw(`GET /${SECRET} HTTP/1.1\r\nHost: ${SECRET}\r\nExpect: ${SECRET}\r\nConnection: close\r\n\r\n`)
  expect(readEntries()).toMatchObject([
    { event: 'report', text: 'A request that could not be read was refused' },
    { event: 'request', method: 'GET', route: 'An unknown address', status: 403 },
  ])
  expectNoSecret()
})

test('a browser that leaves before the answer is still one line, without a status', async () => {
  const { browser } = await world.signInAs(mia)
  const isAsked = Promise.withResolvers<void>()
  const answer = Promise.withResolvers<never>()
  const people = {
    ...world.people,
    readMailbox: () => {
      isAsked.resolve()
      return answer.promise
    },
  }
  const server = world.createServer({}, people)
  await startServer(server, 0)
  const { port } = server.server.address() as AddressInfo
  world.logged.length = 0
  const socket = connect(port, '127.0.0.1')
  socket.write(
    `GET ${LIST_PATH} HTTP/1.1\r\nHost: ${HOST.host}\r\nCookie: ${SESSION}=${browser.cookies.get(SESSION)}\r\n\r\n`,
  )
  await isAsked.promise
  socket.destroy()
  await expect.poll(readEntries).toMatchObject([{ event: 'request', route: LIST_PATH, status: null }])
  answer.reject(new Error(SECRET))
  await server.close()
  expect(readEntries().filter(({ event }) => event === 'request')).toHaveLength(1)
  expectNoSecret()
})
