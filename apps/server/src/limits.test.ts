import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, test } from 'vite-plus/test'
import { READY_PATH } from '@open-requests/core/health'
import {
  FETCH_PATH,
  LIST_PATH,
  MARKS_PATH,
  MOST_REQUESTS_PER_MINUTE,
  SECURITY_HEADERS,
  SIGN_IN_ANSWER_PATH,
  SIGN_IN_PATH,
} from '@open-requests/core/localServer'
import { openTestWorld, type TestWorld } from './testWorld.ts'

const PROXY = '10.0.0.7'
const LONGEST_TEST = { timeout: 30_000 }

let world: TestWorld
beforeEach(async () => {
  world = await openTestWorld()
})
afterEach(() => world.close())

type Visit = { method?: 'GET' | 'POST' | 'PUT'; from?: string; forwardedFor?: string }

const visit = (server: FastifyInstance, url: string, { method = 'GET', from = '10.0.0.1', forwardedFor }: Visit = {}) =>
  server.inject({
    url,
    method,
    remoteAddress: from,
    headers: {
      host: '127.0.0.1:4310',
      origin: 'http://127.0.0.1:4310',
      'content-type': 'application/json',
      ...(forwardedFor && { 'x-forwarded-for': forwardedFor }),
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
    expect(await visitOften(most - 1, () => visit(server, SIGN_IN_PATH))).toEqual(new Set([302]))
    expect((await visit(server, `${SIGN_IN_ANSWER_PATH}?code=some-code`)).statusCode).toBe(302)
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

test('the question whether the page is ready has its own limit', LONGEST_TEST, async () => {
  const { server } = world
  expect(await visitOften(MOST_REQUESTS_PER_MINUTE.health, () => visit(server, READY_PATH))).toEqual(new Set([200]))
  expect((await visit(server, READY_PATH)).statusCode).toBe(429)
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
