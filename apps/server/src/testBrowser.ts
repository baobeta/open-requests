import type { FastifyInstance, LightMyRequestResponse } from 'fastify'
import { readAccountAnswer } from '@open-requests/core/accountMessages'
import { SESSION_PATH, SHOWN_PERSON_HEADER, SIGN_IN_PATH } from '@open-requests/core/localServer'

export const PUBLIC_ADDRESS = 'http://127.0.0.1:4310'

const PAGE = '/'
const FROM_THE_PAGE = {
  'sec-fetch-site': 'same-origin',
  'content-type': 'application/json',
}

type Change = { method: 'POST' | 'PUT' | 'DELETE'; body?: string; headers?: Record<string, string> }

export type TestBrowser = {
  cookies: Map<string, string>
  showPersonOfSession: () => Promise<void>
  open: (address: string) => Promise<LightMyRequestResponse>
  send: (path: string, change: Change) => Promise<LightMyRequestResponse>
  allowAtGoogle: (addressAtGoogle: string) => Promise<string>
  signIn: () => Promise<LightMyRequestResponse>
}

export const createTestBrowser = (server: FastifyInstance, publicAddress = PUBLIC_ADDRESS): TestBrowser => {
  const cookies = new Map<string, string>()
  const { host } = new URL(publicAddress)
  let shownPersonId: string | null = null

  const keepCookies = (answer: LightMyRequestResponse): LightMyRequestResponse => {
    for (const { name, value, maxAge } of answer.cookies) {
      if (maxAge === 0 || value === '') cookies.delete(name)
      else cookies.set(name, value)
    }
    return answer
  }
  const listHeaders = (more: Record<string, string> = {}) => ({
    host,
    ...(cookies.size > 0 && { cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; ') }),
    ...more,
  })

  const open: TestBrowser['open'] = async (address) =>
    keepCookies(await server.inject({ url: address.replace(publicAddress, ''), headers: listHeaders() }))

  const showPersonOfSession = async () => {
    const answer = readAccountAnswer((await open(SESSION_PATH)).body)
    shownPersonId = answer?.outcome === 'signed-in' ? answer.personId : null
  }

  const allowAtGoogle: TestBrowser['allowAtGoogle'] = async (addressAtGoogle) => {
    const { headers } = await fetch(addressAtGoogle, { redirect: 'manual' })
    return headers.get('location') ?? ''
  }

  return {
    cookies,
    showPersonOfSession,
    open,
    send: async (path, { method, body = '{}', headers }) =>
      keepCookies(
        await server.inject({
          url: path,
          method,
          headers: listHeaders({
            origin: publicAddress,
            ...FROM_THE_PAGE,
            ...(shownPersonId !== null && { [SHOWN_PERSON_HEADER]: shownPersonId }),
            ...headers,
          }),
          payload: body,
        }),
      ),
    allowAtGoogle,
    signIn: async () => {
      let answer = await open(SIGN_IN_PATH)
      while (answer.headers.location && !answer.headers.location.startsWith('/')) {
        answer = await open(await allowAtGoogle(answer.headers.location))
      }
      if (answer.headers.location === PAGE) await showPersonOfSession()
      return answer
    },
  }
}
