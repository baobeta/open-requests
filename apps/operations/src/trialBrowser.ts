import { request } from 'node:https'
import { readAccountAnswer, type AccountAnswer } from '@open-requests/core/accountMessages'
import { SESSION_PATH, SHOWN_PERSON_HEADER, SIGN_IN_PATH } from '@open-requests/core/localServer'
import { ADDRESS_OF_THE_TRIAL } from '@open-requests/core/trial'

const LINK = /href="([^"]+)">([^<]+)</g

export type Answer = { status: number; headers: Record<string, string>; cookies: string[]; body: string }

type Question = { method?: string; body?: string; headers?: Record<string, string> }

export type TrialBrowser = {
  cookies: Map<string, string>
  visited: string[]
  ask: (address: string, question?: Question) => Promise<Answer>
  change: (path: string, method: string, body?: string) => Promise<Answer>
  signInAs: (label: string) => Promise<Answer>
  readAccount: () => Promise<AccountAnswer | null>
}

export const createTrialBrowser = (certificate: string): TrialBrowser => {
  const cookies = new Map<string, string>()
  const visited: string[] = []

  const keepCookies = (written: string[]): void => {
    for (const cookie of written) {
      const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(cookie) ?? []
      if (value === '') cookies.delete(name)
      else cookies.set(name, value)
    }
  }

  const ask: TrialBrowser['ask'] = (address, { method = 'GET', body, headers = {} } = {}) =>
    new Promise((resolve, reject) => {
      visited.push(address)
      const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ')
      const asked = request(
        new URL(address, ADDRESS_OF_THE_TRIAL),
        {
          method,
          ca: certificate,
          headers: {
            ...headers,
            ...(cookie !== '' && { cookie }),
            ...(body !== undefined && { 'content-length': Buffer.byteLength(body) }),
          },
        },
        (response) => {
          const parts: Buffer[] = []
          response.on('data', (part: Buffer) => parts.push(part))
          response.on('error', reject)
          response.on('end', () => {
            const written = response.headers['set-cookie'] ?? []
            keepCookies(written)
            resolve({
              status: response.statusCode ?? 0,
              headers: Object.fromEntries(
                Object.entries(response.headers).map(([name, value]) => [name, String(value ?? '')]),
              ),
              cookies: written,
              body: Buffer.concat(parts).toString(),
            })
          })
        },
      )
      asked.on('error', reject)
      asked.end(body)
    })

  const readAccount = async () => readAccountAnswer((await ask(SESSION_PATH)).body)

  const askInventedGoogle = (address: string): Promise<Response> =>
    fetch(address.replace('//invented-google.localhost:', '//127.0.0.1:'), { redirect: 'manual' })

  return {
    cookies,
    visited,
    ask,
    readAccount,
    change: async (path, method, body = '{}') => {
      const account = await readAccount()
      return ask(path, {
        method,
        body,
        headers: {
          origin: ADDRESS_OF_THE_TRIAL,
          'content-type': 'application/json',
          'sec-fetch-site': 'same-origin',
          ...(account?.outcome === 'signed-in' && { [SHOWN_PERSON_HEADER]: account.personId }),
        },
      })
    },
    signInAs: async (label) => {
      const addressAtGoogle = (await ask(SIGN_IN_PATH)).headers.location ?? ''
      const page = await (await askInventedGoogle(addressAtGoogle)).text()
      const link = [...page.matchAll(LINK)].find(([, , text]) => text?.includes(label))?.[1] ?? ''
      const chosen = new URL(link.replaceAll('&amp;', '&'), addressAtGoogle).href
      return ask((await askInventedGoogle(chosen)).headers.get('location') ?? '')
    },
  }
}
