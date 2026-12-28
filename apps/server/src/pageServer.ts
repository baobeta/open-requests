import { access } from 'node:fs/promises'
import { join } from 'node:path'
import fastifyStatic from '@fastify/static'
import fastify, { type FastifyInstance, type FastifyReply } from 'fastify'
import {
  chooseRefusal,
  describeFailedAnswer,
  DRAFTS_PATH,
  LIST_PATH,
  LOCAL_ADDRESS,
  NOT_FOUND,
  PLAIN_TEXT,
  refuseExpectation,
  refuseFailedAnswer,
  SECURITY_HEADERS,
  writeBrokenRequestAnswer,
  type Refusal,
} from '@open-requests/core/localServer'
import { buildPageDrafts, type PageDrafts } from '@open-requests/core/pageDrafts'
import type { PageList } from '@open-requests/core/pageList'
import type { Contact, ProjectFile } from '@open-requests/core/projectFiles'
import type { PersonRole } from '@open-requests/core/roles'
import type { SavedDrafts } from '@open-requests/core/savedDrafts'

export type PageServerParts = {
  pageDirectory: string
  list: Promise<PageList>
  readDrafts: () => Promise<SavedDrafts>
  projectFiles: ProjectFile[]
  contacts: Contact[]
  roles: PersonRole[]
  reportFailure: (description: string) => void
}

type ServerError = { code?: string; statusCode?: number }

const nameError = (error: unknown): string =>
  error instanceof Error ? ((error as ServerError).code ?? error.name) : 'unknown error'

const refuse = (reply: FastifyReply, { status, text }: Refusal): FastifyReply =>
  reply.code(status).headers(SECURITY_HEADERS).type(PLAIN_TEXT).send(text)

export const createPageServer = ({
  pageDirectory,
  list,
  readDrafts,
  projectFiles,
  contacts,
  roles,
  reportFailure,
}: PageServerParts): FastifyInstance => {
  const answerError = (error: unknown, path: string, method: string, host: string | undefined): Refusal => {
    const refusal = chooseRefusal({ method, host }) ?? refuseFailedAnswer((error as ServerError).statusCode)
    if (refusal.status === 500) reportFailure(describeFailedAnswer(path, nameError(error)))
    return refusal
  }

  const server = fastify({
    logger: false,
    return503OnClosing: false,
    http: { requireHostHeader: false },
    frameworkErrors: (error, { url, method, headers }, reply) =>
      refuse(reply, answerError(error, url, method, headers.host)),
    clientErrorHandler: (_error, socket) => {
      if (socket.writable) socket.end(writeBrokenRequestAnswer())
    },
  })

  server.server.on('checkExpectation', ({ method = '', headers }, response) => {
    const { status, text } = refuseExpectation({ method, host: headers.host })
    response.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': PLAIN_TEXT }).end(text)
  })
  server.addHook('onRequest', async ({ method, headers }, reply) => {
    reply.headers(SECURITY_HEADERS)
    const refusal = chooseRefusal({ method, host: headers.host })
    if (refusal) return refuse(reply, refusal)
  })
  server.setNotFoundHandler((_request, reply) => refuse(reply, NOT_FOUND))
  server.setErrorHandler((error, { url, method, headers }, reply) =>
    refuse(reply, answerError(error, url, method, headers.host)),
  )

  server.register(fastifyStatic, {
    root: pageDirectory,
    acceptRanges: false,
    cacheControl: false,
    etag: false,
    lastModified: false,
  })
  server.get(LIST_PATH, async (): Promise<PageList> => list)
  server.get(DRAFTS_PATH, async (): Promise<PageDrafts> => {
    const { items, threads } = await list
    return buildPageDrafts(await readDrafts(), { items, threads, files: projectFiles, contacts, roles })
  })
  return server
}

export type StartOutcome = { outcome: 'started' } | { outcome: 'failed'; reason: string }

export const startServer = async (server: FastifyInstance, port: number): Promise<StartOutcome> => {
  try {
    await server.listen({ port, host: LOCAL_ADDRESS })
    return { outcome: 'started' }
  } catch (error) {
    return { outcome: 'failed', reason: nameError(error) }
  }
}

export const isPageBuilt = async (pageDirectory: string): Promise<boolean> => {
  try {
    await access(join(pageDirectory, 'index.html'))
    return true
  } catch {
    return false
  }
}
