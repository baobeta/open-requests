import { request, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, expect, test } from 'vitest'
import { inventedPeople, makeCase } from '../core/case.ts'
import { LIST_PATH } from '../core/localServer.ts'
import { buildPageList, readPageList } from '../core/pageList.ts'
import { createPageServer, startServer } from './pageServer.ts'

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
const files = new Map([['/index.html', { type: 'text/html; charset=utf-8', content: Buffer.from('<h1>Page</h1>') }]])

const servers: Server[] = []
const start = async (port = 0) => {
  const server = createPageServer(files, Promise.resolve(list))
  servers.push(server)
  return { outcome: await startServer(server, port), port: (server.address() as AddressInfo | null)?.port ?? 0 }
}

afterEach(() => {
  for (const server of servers.splice(0)) server.close()
})

type Answer = { status: number | undefined; headers: IncomingHttpHeaders; text: string }

const visit = (port: number, path: string, host = `127.0.0.1:${port}`): Promise<Answer> =>
  new Promise((resolve, reject) => {
    request({ port, path, host: '127.0.0.1', headers: { host }, agent: false }, (response) => {
      let text = ''
      response.on('data', (part: Buffer) => (text += part.toString()))
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, text }))
    })
      .on('error', reject)
      .end()
  })

test('serves the page and the list, and allows only its own scripts', async () => {
  const { port } = await start()
  const page = await visit(port, '/')
  expect(page).toMatchObject({ status: 200, text: '<h1>Page</h1>' })
  expect(page.headers['content-security-policy']).toContain("script-src 'self'")
  const answer = await visit(port, LIST_PATH)
  expect(answer.headers['content-type']).toBe('application/json; charset=utf-8')
  expect(readPageList(answer.text)).toEqual(list)
})

test('gives nothing to a web address that only pretends to be this computer', async () => {
  const { port } = await start()
  const answer = await visit(port, LIST_PATH, 'attacker.example')
  expect(answer.status).toBe(403)
  expect(answer.text).not.toContain('Visit')
})

test('reports a busy port instead of crashing', async () => {
  const { port } = await start()
  expect(await start(port)).toMatchObject({ outcome: 'EADDRINUSE' })
})
