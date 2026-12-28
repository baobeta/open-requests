import { access } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import { join } from 'node:path'
import fastifyStatic from '@fastify/static'
import fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify'
import {
  chooseRefusal,
  describeFailedAnswer,
  DRAFTS_PATH,
  LARGEST_CHANGE_IN_BYTES,
  LIST_PATH,
  LOCAL_ADDRESS,
  LONGEST_QUESTION_IN_ADDRESS,
  MARKS_PATH,
  NOT_FOUND,
  PLAIN_TEXT,
  refuseExpectation,
  refuseFailedAnswer,
  SECURITY_HEADERS,
  UNREADABLE_CHANGE,
  writeBrokenRequestAnswer,
  type PageRequest,
  type Refusal,
} from '@open-requests/core/localServer'
import { readMarkWish } from '@open-requests/core/markMessages'
import { buildPageDrafts, type PageDrafts } from '@open-requests/core/pageDrafts'
import type { PageList } from '@open-requests/core/pageList'
import type { Contact, ProjectFile } from '@open-requests/core/projectFiles'
import type { PersonRole } from '@open-requests/core/roles'
import type { SavedDrafts } from '@open-requests/core/savedDrafts'
import type { Store } from '@open-requests/store/store'

export type PageServerParts = {
  pageDirectory: string
  list: Promise<PageList>
  readDrafts: () => Promise<SavedDrafts>
  marks: Pick<Store, 'readMarks' | 'changeMark'>
  readCurrentTime: () => Date
  projectFiles: ProjectFile[]
  contacts: Contact[]
  roles: PersonRole[]
  reportFailure: (description: string) => void
}

const MARK_ROUTE = `${MARKS_PATH}/:questionId`

type MarkRequest = { Params: { questionId: string }; Body: string }

type ServerError = { code?: string; statusCode?: number }

const nameError = (error: unknown): string =>
  error instanceof Error ? ((error as ServerError).code ?? error.name) : 'unknown error'

const describeRequest = ({
  method = '',
  url = '',
  headers,
}: Pick<IncomingMessage, 'method' | 'url' | 'headers'>): PageRequest => ({
  method,
  path: url,
  host: headers.host,
  origin: headers.origin,
  contentType: headers['content-type'],
})

const refuse = (reply: FastifyReply, { status, text }: Refusal): FastifyReply =>
  reply.code(status).headers(SECURITY_HEADERS).type(PLAIN_TEXT).send(text)

export const createPageServer = ({
  pageDirectory,
  list,
  readDrafts,
  marks,
  readCurrentTime,
  projectFiles,
  contacts,
  roles,
  reportFailure,
}: PageServerParts): FastifyInstance => {
  const answerError = (error: unknown, request: FastifyRequest): Refusal => {
    const refusal = chooseRefusal(describeRequest(request.raw)) ?? refuseFailedAnswer((error as ServerError).statusCode)
    if (refusal.status === 500)
      reportFailure(describeFailedAnswer(request.routeOptions.url ?? request.url, nameError(error)))
    return refusal
  }

  const server = fastify({
    logger: false,
    return503OnClosing: false,
    http: { requireHostHeader: false },
    routerOptions: { maxParamLength: LONGEST_QUESTION_IN_ADDRESS },
    frameworkErrors: (error, request, reply) => refuse(reply, answerError(error, request)),
    clientErrorHandler: (_error, socket) => {
      if (socket.writable) socket.end(writeBrokenRequestAnswer())
    },
  })

  server.server.on('checkExpectation', (request, response) => {
    const { status, text } = refuseExpectation(describeRequest(request))
    response.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': PLAIN_TEXT }).end(text)
  })
  server.addHook('onRequest', async (request, reply) => {
    reply.headers(SECURITY_HEADERS)
    const refusal = chooseRefusal(describeRequest(request.raw))
    if (refusal) return refuse(reply, refusal)
  })
  server.setNotFoundHandler((_request, reply) => refuse(reply, NOT_FOUND))
  server.setErrorHandler((error, request, reply) => refuse(reply, answerError(error, request)))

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
  server.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    async (_request: FastifyRequest, body: string) => body,
  )
  server.get(MARKS_PATH, () => marks.readMarks())
  server.route<MarkRequest>({
    method: ['PUT', 'DELETE'],
    url: MARK_ROUTE,
    bodyLimit: LARGEST_CHANGE_IN_BYTES,
    handler: async ({ method, params, body }, reply) => {
      const wish = readMarkWish(method, body)
      if (wish === null) return refuse(reply, UNREADABLE_CHANGE)
      const { questionId } = params
      return marks.changeMark({ ...wish, questionId, changedAt: readCurrentTime().toISOString() })
    },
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
