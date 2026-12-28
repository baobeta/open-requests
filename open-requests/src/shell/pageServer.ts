import { createServer, type Server } from 'node:http'
import { chooseReply, LOCAL_ADDRESS, SECURITY_HEADERS } from '../core/localServer.ts'
import { buildPageDrafts, type PageDrafts } from '../core/pageDrafts.ts'
import type { PageList } from '../core/pageList.ts'
import type { Contact, ProjectFile } from '../core/projectFiles.ts'
import type { PersonRole } from '../core/roles.ts'
import type { SavedDrafts } from '../core/savedDrafts.ts'

export type PageFile = { type: string; content: Buffer }

export type PageServerParts = {
  pageFiles: Map<string, PageFile>
  list: Promise<PageList>
  readDrafts: () => Promise<SavedDrafts>
  projectFiles: ProjectFile[]
  contacts: Contact[]
  roles: PersonRole[]
}

export const createPageServer = ({
  pageFiles,
  list,
  readDrafts,
  projectFiles,
  contacts,
  roles,
}: PageServerParts): Server =>
  createServer(async ({ method, headers, url }, response) => {
    const send = (status: number, type: string, content: string | Buffer) =>
      response.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type }).end(content)
    const sendJson = (value: PageList | PageDrafts) =>
      send(200, 'application/json; charset=utf-8', JSON.stringify(value))

    const reply = chooseReply({ method, host: headers.host, url }, [...pageFiles.keys()])
    if (reply.kind === 'refused') return send(reply.status, 'text/plain; charset=utf-8', reply.text)
    if (reply.kind === 'list') return sendJson(await list)
    if (reply.kind === 'drafts') {
      const { items, threads } = await list
      return sendJson(buildPageDrafts(await readDrafts(), { items, threads, files: projectFiles, contacts, roles }))
    }
    const file = pageFiles.get(reply.path)
    if (file) send(200, file.type, file.content)
  })

export const startServer = (server: Server, port: number): Promise<'started' | string> =>
  new Promise((resolve) => {
    server.once('error', (error: NodeJS.ErrnoException) => resolve(error.code ?? error.message))
    server.listen(port, LOCAL_ADDRESS, () => resolve('started'))
  })
