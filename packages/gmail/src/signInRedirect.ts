import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Failure } from '@open-requests/core/commandResult'
import { readRedirect, RETURN_TO_TERMINAL, SIGN_IN_TOOK_TOO_LONG } from '@open-requests/core/gmailSignIn'
import { LOCAL_ADDRESS, NOT_FOUND, PLAIN_TEXT, SECURITY_HEADERS } from '@open-requests/core/localServer'

export type SignInAnswer = { outcome: 'code'; code: string } | Failure

export type AwaitedRedirect = { address: string; answer: Promise<SignInAnswer>; close: () => void }

const ANY_FREE_PORT = 0

const readRequest = ({ method = '', url = '' }: IncomingMessage, address: string, expectedState: string) => {
  const requested = URL.parse(url, address)
  const read = (name: string): string | null => requested?.searchParams.get(name) ?? null
  return readRedirect(
    { method, path: requested?.pathname ?? '', code: read('code'), state: read('state'), error: read('error') },
    expectedState,
  )
}

const reply = (response: ServerResponse, status: number, text: string): void => {
  response.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': PLAIN_TEXT, Connection: 'close' }).end(text)
}

export const awaitRedirect = async (expectedState: string, longestWait: number): Promise<AwaitedRedirect> => {
  const { promise: answer, resolve } = Promise.withResolvers<SignInAnswer>()
  const server = createServer()
  server.listen(ANY_FREE_PORT, LOCAL_ADDRESS)
  await once(server, 'listening')
  const address = `http://${LOCAL_ADDRESS}:${(server.address() as AddressInfo).port}`

  const close = (): void => {
    clearTimeout(timer)
    server.close()
    server.closeAllConnections()
  }
  const timer = setTimeout(() => {
    close()
    resolve(SIGN_IN_TOOK_TOO_LONG)
  }, longestWait)

  server.on('request', (request, response) => {
    const redirect = readRequest(request, address, expectedState)
    if (redirect.outcome === 'ignored') return reply(response, NOT_FOUND.status, NOT_FOUND.text)
    response.on('close', close)
    reply(response, 200, RETURN_TO_TERMINAL)
    resolve(redirect)
  })
  return { address, answer, close }
}
