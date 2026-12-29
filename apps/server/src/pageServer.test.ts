import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { connect, type AddressInfo, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify'
import { afterAll, afterEach, describe, expect, test, vi } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import {
  DRAFTS_PATH,
  LARGEST_CHANGE_IN_BYTES,
  LIST_PATH,
  LOCAL_ADDRESS,
  MARKS_PATH,
  SECURITY_HEADERS,
} from '@open-requests/core/localServer'
import { readLoadedMarks, readMarkAnswer, writeMarkWish, type MarkWish } from '@open-requests/core/markMessages'
import { readPageDrafts } from '@open-requests/core/pageDrafts'
import { buildPageList, readPageList, type PageList } from '@open-requests/core/pageList'
import type { SavedDrafts } from '@open-requests/core/savedDrafts'
import { createStore } from '@open-requests/store/postgresStore'
import { collectLog } from '@open-requests/sync/testLog'
import { createPageServer, isPageBuilt, startServer, type PageServerParts } from './pageServer.ts'
import { openStartedDatabase } from './testWorld.ts'

const { mia, anna } = inventedPeople
const { thread } = makeCase('x', 'direct', 'Visit', [
  { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit? <script>alert(1)</script>' },
])
const list = buildPageList([{ thread, answer: { outcome: 'failed', reason: 'refusal' } }], {
  finder: { kind: 'prepared' },
  mailboxName: 'invented emails',
  projects: [],
  now: new Date('2026-11-20T09:00:00Z'),
})
const listWithQuestion = buildPageList(
  [
    {
      thread,
      answer: { outcome: 'checked', found: [{ emailId: 'x-1', quote: 'When is the visit?', status: 'open' }] },
    },
  ],
  { finder: { kind: 'prepared' }, mailboxName: 'invented emails', projects: [], now: new Date('2026-11-20T09:00:00Z') },
)
const [requestId = ''] = listWithQuestion.items.map(({ id }) => id)
const noDrafts: SavedDrafts = { outcome: 'read', drafts: [] }

const PAGE = '<h1>Page</h1>'
const directory = await mkdtemp(join(tmpdir(), 'open-requests-page-'))
const pageDirectory = join(directory, 'dist')
await mkdir(join(pageDirectory, 'assets'), { recursive: true })
await Promise.all(
  [
    ['index.html', PAGE],
    ['assets/page.js', 'start()'],
    ['assets/page.css', 'main{}'],
    ['assets/letters.woff2', 'letters'],
    ['assets/icon.svg', '<svg/>'],
    ['.hidden', 'secret'],
    ['../.env', 'secret'],
  ].map(([path = '', text = '']) => writeFile(join(pageDirectory, path), text)),
)

const NOW = '2026-11-20T09:00:00.000Z'
const database = await openStartedDatabase()
const servers: FastifyInstance[] = []
const build = (change: Partial<PageServerParts> = {}): FastifyInstance => {
  const server = createPageServer({
    pageDirectory,
    list: Promise.resolve(list),
    readDrafts: async () => noDrafts,
    marks: createStore(database, directory),
    readCurrentTime: () => new Date(NOW),
    readState: database.readState,
    projectFiles: [],
    contacts: [],
    roles: [],
    log: collectLog().log,
    ...change,
  })
  servers.push(server)
  return server
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()))
})

afterAll(async () => {
  await database.close()
  await rm(directory, { recursive: true })
})

const local = { host: '127.0.0.1:4310' }
const visit = (server: FastifyInstance, url: string, change: InjectOptions = {}) =>
  server.inject({ url, headers: local, ...change })

const expectSecurityHeaders = (headers: object) =>
  expect(headers).toMatchObject(
    Object.fromEntries(Object.entries(SECURITY_HEADERS).map(([name, value]) => [name.toLowerCase(), value])),
  )

test('serves the page and the list', async () => {
  const server = build()
  expect(await visit(server, '/')).toMatchObject({ statusCode: 200, body: PAGE })
  const answer = await visit(server, LIST_PATH)
  expect(answer.headers['content-type']).toBe('application/json; charset=utf-8')
  expect(readPageList(answer.body)).toEqual(list)
})

test.each([
  ['/', 'text/html; charset=utf-8'],
  ['/index.html', 'text/html; charset=utf-8'],
  ['/assets/page.js?version=1', 'application/javascript; charset=utf-8'],
  ['/assets/page.css', 'text/css; charset=utf-8'],
  ['/assets/letters.woff2', 'font/woff2'],
  ['/assets/icon.svg', 'image/svg+xml'],
])('sends %s as %s', async (url, type) => {
  const answer = await visit(build(), url)
  expect(answer).toMatchObject({ statusCode: 200 })
  expect(answer.headers['content-type']).toBe(type)
})

test('always sends the whole file, so the browser never keeps an old one', async () => {
  const headers = {
    ...local,
    range: 'bytes=0-1',
    'if-none-match': '"old"',
    'if-modified-since': new Date().toUTCString(),
  }
  expect(await visit(build(), '/', { headers })).toMatchObject({ statusCode: 200, body: PAGE })
})

test.each(['/', LIST_PATH, DRAFTS_PATH, MARKS_PATH])('answers a request for only the headers of %s', async (url) => {
  const server = build()
  const { headers } = await visit(server, url)
  const answer = await visit(server, url, { method: 'HEAD' })
  expect(answer).toMatchObject({ statusCode: 200, body: '' })
  expect(answer.headers['content-length']).toBe(headers['content-length'])
})

test('shows a new draft without a restart', async () => {
  let saved = noDrafts
  const server = build({ readDrafts: async () => saved, list: Promise.resolve(listWithQuestion) })
  expect(readPageDrafts((await visit(server, DRAFTS_PATH)).body, false)).toEqual({
    outcome: 'read',
    drafts: [],
    unlistedCount: 0,
  })
  const draft = { requestId, nextStep: 'person' as const, messages: [], sources: [], reason: 'It needs a promise' }
  saved = { outcome: 'read', drafts: [draft] }
  expect(readPageDrafts((await visit(server, DRAFTS_PATH)).body, false)).toEqual({
    outcome: 'read',
    drafts: [draft],
    unlistedCount: 0,
  })
})

test('still serves the list when the drafts cannot be read', async () => {
  const server = build({ readDrafts: async () => ({ outcome: 'broken', reason: 'Not a list' }) })
  expect(readPageDrafts((await visit(server, DRAFTS_PATH)).body, false)).toEqual({
    outcome: 'broken',
    reason: expect.stringContaining('Not a list'),
  })
  expect(readPageList((await visit(server, LIST_PATH)).body)).toEqual(list)
})

test('shows the page at once, and the list as soon as the mail is checked', async () => {
  const checkedMail = Promise.withResolvers<PageList>()
  const server = build({ list: checkedMail.promise })
  const waiting = visit(server, LIST_PATH)
  expect(await visit(server, '/')).toMatchObject({ statusCode: 200 })
  expect(await Promise.race([waiting, Promise.resolve('still waiting')])).toBe('still waiting')
  checkedMail.resolve(list)
  expect(readPageList((await waiting).body)).toEqual(list)
})

test.each(['/', LIST_PATH, DRAFTS_PATH, MARKS_PATH, '/unknown', '/%zz'])(
  'gives nothing at %s to a web address that only pretends to be this computer',
  async (url) => {
    const answer = await visit(build(), url, { headers: { host: 'attacker.example' } })
    expect(answer).toMatchObject({ statusCode: 403, body: 'This page only answers on this computer' })
    expectSecurityHeaders(answer.headers)
  },
)

test.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'PROPFIND'] as InjectOptions['method'][])(
  'refuses to change anything with %s',
  async (method) => {
    for (const url of ['/', LIST_PATH, DRAFTS_PATH, `${MARKS_PATH}/some-question`, '/unknown']) {
      const answer = await visit(build(), url, { method })
      expect(answer).toMatchObject({ statusCode: 405, body: 'This page is read-only' })
      expectSecurityHeaders(answer.headers)
    }
  },
)

test('refuses a change before it reads what was sent', async () => {
  const answer = await visit(build(), LIST_PATH, {
    method: 'POST',
    headers: { ...local, 'content-type': 'application/json' },
    payload: '{ broken',
  })
  expect(answer).toMatchObject({ statusCode: 405 })
})

describe('marks', () => {
  const LONG_QUESTION = `a-1 ${'wie hoch ist der zaun für die anlage? '.repeat(500)}`
  const QUESTIONS = ['a-1 costs 50% / für 20 €?', 'late', LONG_QUESTION, 'refused', 'large', 'broken', 'a']
  const listWithAllQuestions: PageList = {
    ...listWithQuestion,
    items: QUESTIONS.flatMap((id) => listWithQuestion.items.map((item) => ({ ...item, id }))),
  }
  const buildWithQuestions = (change: Partial<PageServerParts> = {}) =>
    build({ list: Promise.resolve(listWithAllQuestions), ...change })
  type Choice = Omit<MarkWish, 'questionId'>
  const answered: Choice = { mark: { kind: 'answered' }, seenVersion: 0 }
  const waiting: Choice = { mark: { kind: 'waiting', on: 'Tom Falk' }, seenVersion: 0 }
  const fromThePage = { ...local, origin: 'http://127.0.0.1:4310', 'content-type': 'application/json' }

  const send = (server: FastifyInstance, questionId: string, choice: Choice, headers: object = {}) => {
    const { method, body } = writeMarkWish({ questionId, ...choice })
    return visit(server, MARKS_PATH, {
      method,
      headers: { ...fromThePage, ...headers },
      payload: body,
    })
  }
  const contentOf = ({ statusCode, body }: LightMyRequestResponse) => ({ status: statusCode, text: body })
  const readMarks = async (server: FastifyInstance) => {
    const loaded = readLoadedMarks(contentOf(await visit(server, MARKS_PATH)), false)
    if (loaded.outcome === 'failed') throw new Error(loaded.reason)
    return loaded.marks
  }

  test('a mark is saved for everybody, with the time of the server, and can be put back', async () => {
    const questionId = 'a-1 costs 50% / für 20 €?'
    const marked = await send(buildWithQuestions(), questionId, waiting)
    expectSecurityHeaders(marked.headers)
    const saved = { mark: waiting.mark, version: 1, changedAt: NOW }
    expect(readMarkAnswer(contentOf(marked), false)).toEqual({ outcome: 'saved', saved })
    expect(await readMarks(build())).toMatchObject({ [questionId]: saved })
    const putBack = await send(buildWithQuestions(), questionId, { mark: null, seenVersion: 1 })
    expect(readMarkAnswer(contentOf(putBack), false)).toMatchObject({
      outcome: 'saved',
      saved: { mark: null, version: 2 },
    })
  })

  test('somebody with an old page gets the mark that was saved first, and changes nothing', async () => {
    const server = buildWithQuestions()
    await send(server, 'late', answered)
    const saved = { mark: answered.mark, version: 1, changedAt: NOW }
    for (const wish of [waiting, { mark: null, seenVersion: 0 }])
      expect(readMarkAnswer(contentOf(await send(server, 'late', wish)), false)).toEqual({ outcome: 'conflict', saved })
    expect(await readMarks(server)).toMatchObject({ late: saved })
  })

  test('a long question can be marked', async () => {
    const server = buildWithQuestions()
    expect(readMarkAnswer(contentOf(await send(server, LONG_QUESTION, answered)), false)).toMatchObject({
      outcome: 'saved',
    })
    expect(await readMarks(server)).toHaveProperty([LONG_QUESTION])
  })

  test.each([
    ['another origin', { origin: 'https://attacker.example' }, 403],
    ['another content type', { 'content-type': 'text/plain' }, 415],
  ])('a change with %s is refused', async (_name, headers, status) => {
    const server = buildWithQuestions()
    const answer = await send(server, 'refused', answered, headers)
    expect(answer.statusCode).toBe(status)
    expectSecurityHeaders(answer.headers)
    expect(await readMarks(server)).not.toHaveProperty('refused')
  })

  test('a change that is too large is refused', async () => {
    const server = buildWithQuestions()
    const mark = { kind: 'waiting' as const, on: 'x'.repeat(LARGEST_CHANGE_IN_BYTES) }
    const answer = await send(server, 'large', { mark, seenVersion: 0 })
    expect(answer).toMatchObject({ statusCode: 413, body: 'This change is too large' })
    expectSecurityHeaders(answer.headers)
    expect(await readMarks(server)).not.toHaveProperty('large')
  })

  test.each(['', '{ broken', '{"questionId":"broken","mark":{"kind":"deleted"},"seenVersion":0}'])(
    'a change that cannot be read is refused: %s',
    async (payload) => {
      const server = buildWithQuestions()
      const answer = await visit(server, MARKS_PATH, { method: 'PUT', headers: fromThePage, payload })
      expect(answer).toMatchObject({ statusCode: 400, body: 'This change of a mark is not complete or not known' })
      expect(await readMarks(server)).not.toHaveProperty('broken')
    },
  )

  test('a question that is not in the list cannot be marked', async () => {
    const server = buildWithQuestions()
    const answer = await send(server, 'invented question', answered)
    expect(answer).toMatchObject({ statusCode: 404, body: 'This question is not in the list' })
    expectSecurityHeaders(answer.headers)
    expect(await readMarks(server)).not.toHaveProperty(['invented question'])
  })

  test('the page learns why the database did not save or read a mark', async () => {
    const failed = { outcome: 'failed' as const, reason: 'The database could not be opened (ECONNREFUSED)' }
    const server = buildWithQuestions({ marks: { readMarks: async () => failed, changeMark: async () => failed } })
    expect(readMarkAnswer(contentOf(await send(server, 'a', answered)), false)).toEqual(failed)
    expect(readLoadedMarks(contentOf(await visit(server, MARKS_PATH)), false)).toEqual(failed)
  })

  test('the terminal never shows the question when a change fails', async () => {
    const { log, reported } = collectLog()
    const changeMark = () => Promise.reject(Object.assign(new Error('When is the visit?'), { code: 'EACCES' }))
    const server = build({
      marks: { ...createStore(database, directory), changeMark },
      log,
      list: Promise.resolve(listWithQuestion),
    })
    expect(await send(server, requestId, answered)).toMatchObject({ statusCode: 500 })
    expect(reported).toEqual([`${MARKS_PATH} could not be answered (EACCES)`])
  })
})

test.each([
  '/../.env',
  '/%2e%2e/.env',
  '/..%2f.env',
  '/.hidden',
  '/assets',
  '/assets/',
  '/ASSETS/page.js',
  '//index.html',
  '/other',
  '/api',
  `${LIST_PATH}/`,
  '/%zz',
  `/${'long'.repeat(100)}`,
])('finds nothing at %s', async (url) => {
  const answer = await visit(build(), url)
  expect(answer).toMatchObject({ statusCode: 404, body: 'Not found' })
  expectSecurityHeaders(answer.headers)
})

test.each(['/', '/assets/page.js', LIST_PATH, DRAFTS_PATH, MARKS_PATH])(
  'sends the security headers with %s',
  async (url) => {
    const { headers } = await visit(build(), url)
    expectSecurityHeaders(headers)
    expect(headers).not.toHaveProperty('etag')
    expect(headers).not.toHaveProperty('last-modified')
  },
)

test('an error tells the browser nothing, and the terminal only its code', async () => {
  const { log, reported } = collectLog()
  const written = vi.spyOn(process.stdout, 'write')
  const error = Object.assign(new Error('When is the visit? in /Users/mia/drafts.json'), { code: 'EACCES' })
  const answer = await visit(build({ readDrafts: () => Promise.reject(error), log }), DRAFTS_PATH)
  expect(answer).toMatchObject({
    statusCode: 500,
    body: 'This tool could not answer. Try again, or tell the person who runs it',
  })
  expectSecurityHeaders(answer.headers)
  expect(reported).toEqual([`${DRAFTS_PATH} could not be answered (EACCES)`])
  expect(written).not.toHaveBeenCalled()
  written.mockRestore()
})

test('an unknown address is not reported as a failure', async () => {
  const { log, reported } = collectLog()
  const server = build({ log })
  await visit(server, '/other')
  await visit(server, '/%zz')
  expect(reported).toEqual([])
})

const sendRaw = (port: number, text: string): Promise<string> =>
  new Promise((resolve, reject) => {
    let answer = ''
    connect(port, LOCAL_ADDRESS)
      .on('data', (part) => (answer += part.toString()))
      .on('error', reject)
      .on('end', () => resolve(answer))
      .end(text)
  })

const portOf = (server: FastifyInstance): number => (server.server.address() as AddressInfo).port

test('only listens on this computer, and refuses broken requests safely', async () => {
  const server = build()
  expect(await startServer(server, 0)).toEqual({ outcome: 'started' })
  expect(server.addresses()).toMatchObject([{ address: LOCAL_ADDRESS }])
  const policy = SECURITY_HEADERS['Content-Security-Policy']
  const broken = await sendRaw(portOf(server), 'nonsense\r\n\r\n')
  expect(broken).toMatch(/^HTTP\/1\.1 400 /)
  expect(broken).toContain(policy)
  const withoutHost = await sendRaw(portOf(server), `GET ${LIST_PATH} HTTP/1.1\r\nConnection: close\r\n\r\n`)
  expect(withoutHost).toMatch(/^HTTP\/1\.1 403 /)
  expect(withoutHost).toContain(policy)
})

const countConnections = (server: FastifyInstance): Promise<number> =>
  new Promise((resolve, reject) =>
    server.server.getConnections((error, count) => (error ? reject(error) : resolve(count))),
  )

const keepOneSideOpen = (port: number, text: string): Promise<Socket> =>
  new Promise((resolve, reject) => {
    const socket = connect({ port, host: LOCAL_ADDRESS, allowHalfOpen: true })
      .on('error', reject)
      .on('connect', () => socket.write(text, () => resolve(socket)))
      .resume()
  })

test('a visitor who sends a broken request cannot keep the connection', async () => {
  const server = build()
  await startServer(server, 0)
  const sockets = await Promise.all(
    Array.from({ length: 20 }, () => keepOneSideOpen(portOf(server), 'nonsense\r\n\r\n')),
  )
  await vi.waitFor(async () => expect(await countConnections(server)).toBe(0))
  for (const socket of sockets) socket.destroy()
})

test('a visitor who never finishes a request cannot keep the connection', async () => {
  const server = build({ longestRequestInMilliseconds: 300 })
  await startServer(server, 0)
  const unfinished = [
    `GET ${LIST_PATH} HTTP/1.1\r\nHost: 127.0.0.1:4310\r\n`,
    `PUT ${MARKS_PATH} HTTP/1.1\r\nHost: 127.0.0.1:4310\r\nOrigin: http://127.0.0.1:4310\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n{`,
  ]
  const sockets = await Promise.all(unfinished.map((text) => keepOneSideOpen(portOf(server), text)))
  await vi.waitFor(async () => expect(await countConnections(server)).toBe(2))
  await vi.waitFor(async () => expect(await countConnections(server)).toBe(0), { timeout: 5_000 })
  for (const socket of sockets) socket.destroy()
})

test.each([
  ['127.0.0.1:4310', 417],
  ['attacker.example', 403],
])('refuses what no browser expects from %s with the same security headers', async (host, status) => {
  const server = build()
  await startServer(server, 0)
  const request = `GET ${LIST_PATH} HTTP/1.1\r\nHost: ${host}\r\nExpect: something\r\nConnection: close\r\n\r\n`
  const answer = await sendRaw(portOf(server), request)
  expect(answer).toMatch(new RegExp(`^HTTP/1\\.1 ${status} `))
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(answer).toContain(`${name}: ${value}`)
})

test('listens on the address that the settings name, as a container needs it', async () => {
  const server = build()
  expect(await startServer(server, 0, '0.0.0.0')).toEqual({ outcome: 'started' })
  expect(server.addresses()).toMatchObject([{ address: '0.0.0.0' }])
})

test('reports a busy port instead of crashing', async () => {
  const server = build()
  await startServer(server, 0)
  expect(await startServer(build(), portOf(server))).toEqual({ outcome: 'failed', reason: 'EADDRINUSE' })
})

test('knows whether the page was built', async () => {
  expect(await isPageBuilt(pageDirectory)).toBe(true)
  expect(await isPageBuilt(join(directory, 'missing'))).toBe(false)
})
