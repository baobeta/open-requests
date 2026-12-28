import { once } from 'node:events'
import { connect, type AddressInfo, type Socket } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import fastify, { type FastifyInstance } from 'fastify'
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { startServer, stopServer } from './pageServer.ts'

const SHORT_GRACE_IN_MILLISECONDS = 200
const LONG_GRACE_IN_MILLISECONDS = 5_000
const SLOW_ANSWER_IN_MILLISECONDS = 300
const TOLERANCE_IN_MILLISECONDS = 1_500

let server: FastifyInstance
let port: number
beforeEach(async () => {
  server = fastify()
  server.get('/slow', async () => {
    await wait(SLOW_ANSWER_IN_MILLISECONDS)
    return 'finished'
  })
  server.get('/never', () => new Promise(() => {}))
  await startServer(server, 0)
  ;({ port } = server.server.address() as AddressInfo)
})
afterEach(() => server.server.closeAllConnections())

const openConnection = async (text = ''): Promise<Socket> => {
  const socket = connect(port, '127.0.0.1')
  await once(socket, 'connect')
  if (text !== '') {
    const isAsked = once(server.server, 'request')
    socket.write(text)
    await isAsked
  }
  return socket
}

const ask = (path: string): string => `GET ${path} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n`

const measureStop = async (grace: number): Promise<number> => {
  const startedAt = performance.now()
  await stopServer(server, grace)
  return performance.now() - startedAt
}

test('a request that is running when the page stops still gets its answer', async () => {
  const socket = await openConnection(ask('/slow'))
  let answer = ''
  socket.on('data', (part) => (answer += part.toString()))
  const isClosed = once(socket, 'close')
  expect(await measureStop(LONG_GRACE_IN_MILLISECONDS)).toBeLessThan(
    SLOW_ANSWER_IN_MILLISECONDS + TOLERANCE_IN_MILLISECONDS,
  )
  await isClosed
  expect(answer).toMatch(/^HTTP\/1\.1 200 [\s\S]*finished$/)
})

test('a page that stops takes no new connection', async () => {
  const socket = await openConnection(ask('/slow'))
  const stopped = stopServer(server, LONG_GRACE_IN_MILLISECONDS)
  await wait(SLOW_ANSWER_IN_MILLISECONDS / 3)
  const [error] = await once(connect(port, '127.0.0.1'), 'error')
  expect(error).toMatchObject({ code: 'ECONNREFUSED' })
  await stopped
  socket.destroy()
})

test.each([
  ['a connection that never asked for anything', ''],
  ['a request that never ends', ask('/never')],
])('%s does not keep the page from stopping', async (_name, text) => {
  const socket = await openConnection(text)
  socket.on('error', () => {})
  expect(await measureStop(SHORT_GRACE_IN_MILLISECONDS)).toBeLessThan(
    SHORT_GRACE_IN_MILLISECONDS + TOLERANCE_IN_MILLISECONDS,
  )
})
