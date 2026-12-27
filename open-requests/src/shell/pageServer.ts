import { createServer, type Server } from 'node:http'
import { chooseReply, LOCAL_ADDRESS, SECURITY_HEADERS } from '../core/localServer.ts'
import type { PageList } from '../core/pageList.ts'

export type PageFile = { type: string; content: Buffer }

export const createPageServer = (files: Map<string, PageFile>, list: Promise<PageList>): Server =>
  createServer(async ({ method, headers, url }, response) => {
    const send = (status: number, type: string, content: string | Buffer) =>
      response.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type }).end(content)

    const reply = chooseReply({ method, host: headers.host, url }, [...files.keys()])
    if (reply.kind === 'refused') return send(reply.status, 'text/plain; charset=utf-8', reply.text)
    if (reply.kind === 'list') return send(200, 'application/json; charset=utf-8', JSON.stringify(await list))
    const file = files.get(reply.path)
    if (file) send(200, file.type, file.content)
  })

export const startServer = (server: Server, port: number): Promise<'started' | string> =>
  new Promise((resolve) => {
    server.once('error', (error: NodeJS.ErrnoException) => resolve(error.code ?? error.message))
    server.listen(port, LOCAL_ADDRESS, () => resolve('started'))
  })
