import { get } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { READY_PATH } from '@open-requests/core/health'
import {
  FETCH_PATH,
  LIST_PATH,
  MARKS_PATH,
  MOST_REQUESTS_PER_MINUTE,
  SECURITY_HEADERS,
  SESSION_PATH,
  SIGN_IN_PATH,
  SIGN_OUT_PATH,
} from '@open-requests/core/localServer'
import { hashSecret } from '@open-requests/store/hashes'
import { startServer } from './pageServer.ts'
import { mia, openTestWorld, SESSION, tom, type TestWorld } from './testWorld.ts'

const PROXY = '10.0.0.7'
const REQUESTS_OF_A_SIGN_IN = 2
const LONGEST_TEST = { timeout: 30_000 }

let world: TestWorld
beforeEach(async () => {
  world = await openTestWorld()
})
afterEach(() => world.close())

type Visit = { method?: 'GET' | 'POST' | 'PUT'; from?: string; forwardedFor?: string; cookie?: string }

const visit = (
  server: FastifyInstance,
  url: string,
  { method = 'GET', from = '10.0.0.1', forwardedFor, cookie }: Visit = {},
) =>
  server.inject({
    url,
    method,
    remoteAddress: from,
    headers: {
      host: '127.0.0.1:4310',
      origin: 'http://127.0.0.1:4310',
      'content-type': 'application/json',
      ...(forwardedFor && { 'x-forwarded-for': forwardedFor }),
      ...(cookie && { cookie }),
    },
  })

const visitOften = async (count: number, visitOnce: () => ReturnType<typeof visit>): Promise<Set<number>> => {
  const statuses = new Set<number>()
  for (let index = 0; index < count; index += 1) statuses.add((await visitOnce()).statusCode)
  return statuses
}

test(
  'too many sign-ins from one address are refused for a while, and others can still sign in',
  LONGEST_TEST,
  async () => {
    const { server } = world
    const most = MOST_REQUESTS_PER_MINUTE['sign-in']
    expect(await visitOften(most, () => visit(server, SIGN_IN_PATH))).toEqual(new Set([302]))
    const refused = await visit(server, SIGN_IN_PATH)
    expect(refused).toMatchObject({
      statusCode: 429,
      body: 'Too many requests came from this address. Wait a minute, then try again',
    })
    const wait = Number(refused.headers['retry-after'])
    expect(wait).toBeGreaterThan(0)
    expect(wait).toBeLessThanOrEqual(60)
    expect(refused.headers['content-security-policy']).toBe(SECURITY_HEADERS['Content-Security-Policy'])
    expect((await visit(server, SIGN_IN_PATH, { from: '10.0.0.2' })).statusCode).toBe(302)
    expect((await visit(server, LIST_PATH)).statusCode).toBe(401)
    expect((await visit(server, '/')).statusCode).toBe(200)
  },
)

test('too many changes from one address are refused before the database is asked', LONGEST_TEST, async () => {
  const { server } = world
  const paths = [MARKS_PATH, FETCH_PATH]
  const change = (path: string) => visit(server, path, { method: path === MARKS_PATH ? 'PUT' : 'POST' })
  let count = 0
  const changeSomething = () => change(paths[(count += 1) % paths.length] ?? '')
  expect(await visitOften(MOST_REQUESTS_PER_MINUTE.change, changeSomething)).toEqual(new Set([401]))
  expect((await change(MARKS_PATH)).statusCode).toBe(429)
  expect((await visit(server, SIGN_IN_PATH)).statusCode).toBe(302)
})

test('an address that waits as long as the refusal says gets in again, and not sooner', LONGEST_TEST, async () => {
  const { server } = world
  await server.ready()
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    const most = MOST_REQUESTS_PER_MINUTE.health
    expect(await visitOften(most, () => visit(server, READY_PATH))).toEqual(new Set([200]))
    vi.advanceTimersByTime(59_000)
    expect((await visit(server, READY_PATH)).statusCode).toBe(429)
    vi.advanceTimersByTime(1_001)
    expect((await visit(server, READY_PATH)).statusCode).toBe(200)
  } finally {
    vi.useRealTimers()
  }
})

test('the question whether the page is ready has its own limit', LONGEST_TEST, async () => {
  const { server } = world
  expect(await visitOften(MOST_REQUESTS_PER_MINUTE.health, () => visit(server, READY_PATH))).toEqual(new Set([200]))
  expect((await visit(server, READY_PATH)).statusCode).toBe(429)
})

test('another way to write the address of the sign-in does not get around its limit', LONGEST_TEST, async () => {
  const { browser } = await world.signInAs(mia)
  const cookie = `${SESSION}=${browser.cookies.get(SESSION)}`
  const { server } = world
  const most = MOST_REQUESTS_PER_MINUTE['sign-in']
  expect(await visitOften(most, () => visit(server, '/api/sign%2Din', { cookie }))).toEqual(new Set([302]))
  expect((await visit(server, '/api/sign%2Din', { cookie })).statusCode).toBe(429)
  expect((await visit(server, SIGN_IN_PATH)).statusCode).toBe(429)
  await startServer(server, 0)
  const { port } = server.server.address() as AddressInfo
  const askWithWholeAddress = () =>
    new Promise<number | undefined>((resolve, reject) => {
      const path = `http://127.0.0.1:4310${SIGN_IN_PATH}`
      get({ port, host: '127.0.0.1', path, headers: { host: '127.0.0.1:4310', cookie } }, (response) =>
        resolve(response.resume().statusCode),
      ).on('error', reject)
    })
  for (let count = REQUESTS_OF_A_SIGN_IN; count < most; count += 1) expect(await askWithWholeAddress()).toBe(302)
  expect(await askWithWholeAddress()).toBe(429)
})

test(
  'invented sessions from one address are refused after a while, before the database is asked',
  LONGEST_TEST,
  async () => {
    const { browser } = await world.signInAs(mia)
    const known = `${SESSION}=${browser.cookies.get(SESSION)}`
    const most = MOST_REQUESTS_PER_MINUTE['unknown-session']
    const readSession = vi.spyOn(world.people, 'readSession')
    const { server } = world
    expect(await visitOften(most, () => visit(server, LIST_PATH, { cookie: known }))).toEqual(new Set([200]))
    let count = 0
    const guess = (path: string) => visit(server, path, { cookie: `${SESSION}=guess-${(count += 1)}` })
    expect(await visitOften(most / 2, () => guess(LIST_PATH))).toEqual(new Set([401]))
    expect(await visitOften(most / 2, () => guess(SESSION_PATH))).toEqual(new Set([200]))
    readSession.mockClear()
    expect((await guess(LIST_PATH)).statusCode).toBe(429)
    expect((await guess(SESSION_PATH)).statusCode).toBe(429)
    expect(readSession).not.toHaveBeenCalled()
    expect((await visit(server, LIST_PATH, { cookie: known, from: '10.0.0.2' })).statusCode).toBe(200)
    expect((await visit(server, '/')).statusCode).toBe(200)
  },
)

describe('while somebody sends invented sessions from the same address', LONGEST_TEST, () => {
  const most = MOST_REQUESTS_PER_MINUTE['unknown-session']
  const cookieOf = (token = '') => `${SESSION}=${token}`
  const inventSessions = (server: FastifyInstance) => {
    let count = 0
    return () => visit(server, LIST_PATH, { cookie: cookieOf(`guess-${(count += 1)}`) })
  }

  test('a person who just signed in or was just here can go on, and the invented sessions stay refused', async () => {
    const { server } = world
    const { browser } = await world.signInAs(mia)
    const known = cookieOf(browser.cookies.get(SESSION))
    const guess = inventSessions(server)
    expect(await visitOften(most, guess)).toEqual(new Set([401]))
    expect((await guess()).statusCode).toBe(429)
    expect((await visit(server, SESSION_PATH, { cookie: known })).json()).toMatchObject({ outcome: 'signed-in' })
    expect((await visit(server, LIST_PATH, { cookie: known })).statusCode).toBe(200)
    expect((await guess()).statusCode).toBe(429)
    const { browser: browserOfTom } = await world.signInAs(tom)
    const justSignedIn = cookieOf(browserOfTom.cookies.get(SESSION))
    expect((await visit(server, LIST_PATH, { cookie: justSignedIn })).statusCode).toBe(200)
  })

  test('the requests of a known person make no room for more invented sessions', async () => {
    const server = world.createServer()
    const { browser } = await world.signInAs(mia)
    const known = cookieOf(browser.cookies.get(SESSION))
    const guess = inventSessions(server)
    expect(await visitOften(most / 2, guess)).toEqual(new Set([401]))
    expect(await visitOften(10, () => visit(server, LIST_PATH, { cookie: known }))).toEqual(new Set([200]))
    expect(await visitOften(most / 2, guess)).toEqual(new Set([401]))
    expect((await guess()).statusCode).toBe(429)
    await server.close()
  })

  test('a session loses this right at once when the person signs out', async () => {
    const { server } = world
    const { browser } = await world.signInAs(mia)
    const ended = cookieOf(browser.cookies.get(SESSION))
    await visitOften(most, inventSessions(server))
    expect((await visit(server, LIST_PATH, { cookie: ended })).statusCode).toBe(200)
    expect((await browser.send(SIGN_OUT_PATH, { method: 'POST' })).statusCode).toBe(200)
    const readSession = vi.spyOn(world.people, 'readSession')
    expect((await visit(server, LIST_PATH, { cookie: ended })).statusCode).toBe(429)
    expect(readSession).not.toHaveBeenCalled()
  })

  test('a session that was ended elsewhere loses this right when the database refuses it', async () => {
    const { server } = world
    const { browser } = await world.signInAs(mia)
    const token = browser.cookies.get(SESSION) ?? ''
    await visitOften(most, inventSessions(server))
    await world.people.endSession(hashSecret(token))
    expect((await visit(server, LIST_PATH, { cookie: cookieOf(token) })).statusCode).toBe(401)
    expect((await visit(server, LIST_PATH, { cookie: cookieOf(token) })).statusCode).toBe(429)
  })

  test('a session that is too old loses this right when it is refused', async () => {
    const { server } = world
    const { browser } = await world.signInAs(mia)
    const cookie = cookieOf(browser.cookies.get(SESSION))
    await visitOften(most, inventSessions(server))
    vi.spyOn(world.people, 'readSession').mockImplementationOnce(async () => ({
      outcome: 'read',
      session: { createdAt: '2026-11-19T09:00:00.000Z', lastUsedAt: '2026-11-19T09:00:00.000Z' },
      person: { personId: await world.personIdOf(browser), address: mia.address },
    }))
    expect((await visit(server, LIST_PATH, { cookie })).statusCode).toBe(401)
    expect((await visit(server, LIST_PATH, { cookie })).statusCode).toBe(429)
  })
})

describe('the address of a visitor', LONGEST_TEST, () => {
  const most = MOST_REQUESTS_PER_MINUTE['sign-in']

  test('cannot be made up while no proxy is trusted', async () => {
    let count = 0
    const pretend = () => visit(world.server, SIGN_IN_PATH, { forwardedFor: `10.1.0.${(count += 1)}` })
    expect(await visitOften(most, pretend)).toEqual(new Set([302]))
    expect((await pretend()).statusCode).toBe(429)
  })

  test('comes from the proxy that the setting names, and from nobody else', async () => {
    const server = world.createServer({ trustedProxies: [PROXY] })
    const visitThrough = (forwardedFor: string, from = PROXY) => visit(server, SIGN_IN_PATH, { from, forwardedFor })
    expect(await visitOften(most, () => visitThrough('10.1.0.1'))).toEqual(new Set([302]))
    expect((await visitThrough('10.1.0.1')).statusCode).toBe(429)
    expect((await visitThrough('10.1.0.2')).statusCode).toBe(302)
    expect((await visitThrough('10.9.9.9, 10.1.0.1')).statusCode).toBe(429)
    expect(await visitOften(most, () => visitThrough('10.1.0.3', '10.0.0.8'))).toEqual(new Set([302]))
    expect((await visitThrough('10.1.0.4', '10.0.0.8')).statusCode).toBe(429)
    await server.close()
  })
})
