import { randomBytes } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, test } from 'vite-plus/test'
import { MOST_REQUESTS_PER_MINUTE, SIGN_IN_ANSWER_PATH, SIGN_IN_PATH } from '@open-requests/core/localServer'
import { createTestBrowser, PUBLIC_ADDRESS, type TestBrowser } from './testBrowser.ts'
import { ATTEMPT, mia, openTestWorld, SESSION, testSettings, type TestWorld } from './testWorld.ts'

const LONGEST_TEST = { timeout: 60_000 }
const ADDRESSES_OF_A_FLOOD = 17
const OFFICE = '10.0.0.1'
const OTHER_SIGN_IN = '/?sign-in=other-sign-in'

let world: TestWorld
beforeEach(async () => {
  world = await openTestWorld()
})
afterEach(() => world.close())

const startAtGoogle = async (): Promise<{ browser: TestBrowser; returned: string; attempt: string }> => {
  const browser = createTestBrowser(world.server)
  const started = await browser.open(SIGN_IN_PATH)
  const returned = await browser.allowAtGoogle(started.headers.location ?? '')
  return { browser, returned, attempt: browser.cookies.get(ATTEMPT) ?? '' }
}

const visit = (url: string, remoteAddress: string, cookie = '') =>
  world.server.inject({
    url: url.replace(PUBLIC_ADDRESS, ''),
    remoteAddress,
    headers: { host: '127.0.0.1:4310', 'sec-fetch-site': 'cross-site', ...(cookie !== '' && { cookie }) },
  })

const start = (remoteAddress: string) =>
  world.server.inject({ url: SIGN_IN_PATH, remoteAddress, headers: { host: '127.0.0.1:4310' } })

const changeOneByte = (sealed: string): string => {
  const [version, nonce, content = ''] = sealed.split('.')
  const bytes = Buffer.from(content, 'base64url')
  bytes.writeUInt8(bytes.readUInt8(0) ^ 1, 0)
  return [version, nonce, bytes.toString('base64url')].join('.')
}

test('a person at Google still gets in after 1,020 other sign-ins were started', LONGEST_TEST, async () => {
  const { browser, returned } = await startAtGoogle()
  world.passMinutes(1)
  for (let address = 1; address <= ADDRESSES_OF_A_FLOOD; address += 1)
    for (let count = 0; count < MOST_REQUESTS_PER_MINUTE['sign-in']; count += 1)
      expect((await start(`10.2.0.${address}`)).statusCode).toBe(302)
  expect(await browser.open(returned)).toMatchObject({ headers: { location: '/' } })
  expect(browser.cookies.has(SESSION)).toBe(true)
})

describe('a started sign-in', () => {
  test('is kept only in the browser, and nobody can read it there', async () => {
    const { returned, attempt } = await startAtGoogle()
    const state = new URL(returned).searchParams.get('state') ?? ''
    expect(state).toMatch(/^[\w-]{43}$/)
    expect(attempt).toMatch(/^v1\.[\w-]+\.[\w-]+$/)
    expect(attempt).not.toContain(state)
  })

  test('is refused with the cookie of another browser, with a changed one and with an invented one', async () => {
    const { returned, attempt } = await startAtGoogle()
    const other = await startAtGoogle()
    const state = new URL(returned).searchParams.get('state') ?? ''
    for (const cookie of [other.attempt, changeOneByte(attempt), state, '']) {
      const browser = createTestBrowser(world.server)
      browser.cookies.set(ATTEMPT, cookie)
      expect((await browser.open(returned)).headers.location).toBe(OTHER_SIGN_IN)
      expect(browser.cookies.has(SESSION)).toBe(false)
    }
    expect(world.google.requests.filter(({ path }) => path === '/token')).toEqual([])
  })

  test('is not ended by a refusal that carries another state', async () => {
    const { browser, returned } = await startAtGoogle()
    const forged = await browser.open(`${SIGN_IN_ANSWER_PATH}?state=a&error=access_denied`)
    expect(forged.headers.location).toBe(OTHER_SIGN_IN)
    expect(await browser.open(returned)).toMatchObject({ headers: { location: '/' } })
  })

  test('is refused when its cookie is old, and the cookie is gone after that', async () => {
    const { browser, returned } = await startAtGoogle()
    world.passMinutes(5.1)
    expect((await browser.open(returned)).headers.location).toBe('/?sign-in=too-late')
    expect(browser.cookies.has(ATTEMPT)).toBe(false)
  })

  test('is refused when it is used a second time, and Google is not asked again', async () => {
    const { browser, returned, attempt } = await startAtGoogle()
    expect(await browser.open(returned)).toMatchObject({ headers: { location: '/' } })
    const replaying = createTestBrowser(world.server)
    replaying.cookies.set(ATTEMPT, attempt)
    expect((await replaying.open(returned)).headers.location).toBe(OTHER_SIGN_IN)
    expect(replaying.cookies.has(SESSION)).toBe(false)
    expect(world.google.requests.filter(({ path }) => path === '/token')).toHaveLength(1)
  })

  test('of two answers at the same moment only one gets in', async () => {
    const { returned, attempt } = await startAtGoogle()
    const answers = await Promise.all(
      [1, 2].map(() => {
        const browser = createTestBrowser(world.server)
        browser.cookies.set(ATTEMPT, attempt)
        return browser.open(returned)
      }),
    )
    expect(answers.map(({ headers }) => headers.location)).toEqual(expect.arrayContaining(['/', OTHER_SIGN_IN]))
  })

  test('that began before the token key was changed can still be finished', async () => {
    const { returned, attempt } = await startAtGoogle()
    const newKey = randomBytes(32).toString('base64')
    const finishAt = async (tokenKeyBefore: string | null) => {
      const server = world.createServer({ tokenKey: newKey, tokenKeyBefore })
      const browser = createTestBrowser(server)
      browser.cookies.set(ATTEMPT, attempt)
      const { headers } = await browser.open(returned)
      await server.close()
      return headers.location
    }
    expect(await finishAt(null)).toBe(OTHER_SIGN_IN)
    expect(await finishAt(testSettings.tokenKey)).toBe('/')
  })
})

test('answers that belong to no sign-in do not use up the sign-ins of an office', LONGEST_TEST, async () => {
  const { attempt } = await startAtGoogle()
  const most = MOST_REQUESTS_PER_MINUTE['sign-in']
  for (let count = 0; count <= most; count += 1) {
    expect((await visit(`${SIGN_IN_ANSWER_PATH}?x=1`, OFFICE)).headers.location).toBe(OTHER_SIGN_IN)
    const withOtherState = await visit(`${SIGN_IN_ANSWER_PATH}?state=a&code=b`, OFFICE, `${ATTEMPT}=${attempt}`)
    expect(withOtherState.headers.location).toBe(OTHER_SIGN_IN)
  }
  expect((await start(OFFICE)).statusCode).toBe(302)
})

test('answers that belong to a started sign-in count as sign-ins', LONGEST_TEST, async () => {
  world.google.behavior.account = mia
  const { returned, attempt } = await startAtGoogle()
  for (let count = 0; count < MOST_REQUESTS_PER_MINUTE['sign-in']; count += 1)
    expect((await visit(returned, OFFICE, `${ATTEMPT}=${attempt}`)).statusCode).toBe(302)
  expect((await start(OFFICE)).statusCode).toBe(429)
})
