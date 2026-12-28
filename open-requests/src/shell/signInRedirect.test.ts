import { afterEach, expect, test } from 'vite-plus/test'
import { awaitRedirect, type AwaitedRedirect } from './signInRedirect.ts'

const LONG = 10_000
const open: AwaitedRedirect[] = []

const start = async (longestWait = LONG): Promise<AwaitedRedirect> => {
  const redirect = await awaitRedirect('right-state', longestWait)
  open.push(redirect)
  return redirect
}

afterEach(() => {
  open.splice(0).forEach(({ close }) => close())
})

const isClosed = async (address: string): Promise<boolean> => {
  try {
    await fetch(address)
    return false
  } catch {
    return true
  }
}

test('hands over the code, answers with plain text and closes', async () => {
  const { address, answer } = await start()
  expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
  const response = await fetch(`${address}/?code=some-code&state=right-state`)
  expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8')
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.text()).not.toContain('some-code')
  expect(await answer).toEqual({ outcome: 'code', code: 'some-code' })
  expect(await isClosed(address)).toBe(true)
})

test.each([
  ['another state', '?code=some-code&state=wrong', 'does not belong'],
  ['a refusal', '?error=access_denied&state=right-state', 'refused'],
])('ends the sign-in after %s', async (_name, query, words) => {
  const { address, answer } = await start()
  await (await fetch(`${address}/${query}`)).text()
  expect(await answer).toEqual({ outcome: 'failed', reason: expect.stringContaining(words) })
  expect(await isClosed(address)).toBe(true)
})

test('keeps waiting after other requests of the browser', async () => {
  const { address, answer } = await start()
  const icon = await fetch(`${address}/favicon.ico`)
  expect(icon.status).toBe(404)
  await icon.text()
  await (await fetch(address + '//')).text()
  await (await fetch(`${address}/?code=some-code&state=right-state`)).text()
  expect(await answer).toMatchObject({ outcome: 'code' })
})

test('stops waiting after a while', async () => {
  const { address, answer } = await start(20)
  expect(await answer).toEqual({ outcome: 'failed', reason: expect.stringContaining('Nobody finished the sign-in') })
  expect(await isClosed(address)).toBe(true)
})
