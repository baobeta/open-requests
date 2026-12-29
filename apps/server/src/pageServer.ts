import { access } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import { join } from 'node:path'
import fastifyCookie from '@fastify/cookie'
import fastifyStatic from '@fastify/static'
import fastify, { type FastifyBaseLogger, type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify'
import { describeEmailUse, needSignIn, NO_SIGN_IN_NEEDED } from '@open-requests/core/accountMessages'
import type { Failure, ReadFailure } from '@open-requests/core/commandResult'
import {
  ACCOUNT_PATH,
  buildSecurityHeaders,
  chooseRefusal,
  describeFailedAnswer,
  DRAFTS_PATH,
  FETCH_PATH,
  LARGEST_CHANGE_IN_BYTES,
  LIST_PATH,
  LOCAL_ADDRESS,
  MARKS_PATH,
  needsSession,
  NO_SESSION,
  NOT_FOUND,
  PLAIN_TEXT,
  refuseExpectation,
  refuseFailedAnswer,
  refuseFailure,
  refuseOtherPerson,
  SECURITY_HEADERS,
  SESSION_PATH,
  SHOWN_PERSON_HEADER,
  SIGN_OUT_PATH,
  TOO_MANY_REQUESTS,
  UNKNOWN_QUESTION,
  UNREADABLE_CHANGE,
  writeBrokenRequestAnswer,
  BROKEN_REQUEST_REFUSED,
  type PageRequest,
  type Refusal,
  type SignInState,
} from '@open-requests/core/localServer'
import type { CheckingProgram } from '@open-requests/core/mailboxCheck'
import { readMarkWish } from '@open-requests/core/markMessages'
import { buildPageDrafts } from '@open-requests/core/pageDrafts'
import { hasQuestion, type PageList } from '@open-requests/core/pageList'
import type { SignedInPerson } from '@open-requests/core/people'
import type { Contact, ProjectFile } from '@open-requests/core/projectFiles'
import type { PersonRole } from '@open-requests/core/roles'
import type { SavedDrafts } from '@open-requests/core/savedDrafts'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { SESSION_COOKIE } from '@open-requests/core/session'
import type { GoogleSignIn } from '@open-requests/gmail/googleClient'
import type { createFinder } from '@open-requests/mailbox/finders'
import type { Jobs } from '@open-requests/store/jobs'
import type { HighestPrice, People } from '@open-requests/store/people'
import type { Store } from '@open-requests/store/store'
import { createReport } from '@open-requests/sync/programLog'
import type { Checks } from '@open-requests/sync/startChecks'
import { addAddressLimits, type VisitorQuestions } from './addressLimits.ts'
import { deletePerson } from './deletePerson.ts'
import { nameError, type ServerError } from './errorNames.ts'
import { addHealthRoutes, type HealthParts } from './healthRoutes.ts'
import { createPersonChecks } from './personChecks.ts'
import { openPersonMailbox } from './personMailbox.ts'
import { logAnswerWithoutRoute, makeRequestId, OneLinePerRequest, UNKNOWN_ADDRESS } from './requestLog.ts'
import { createSessions } from './sessions.ts'
import { addSignInRoutes } from './signInRoutes.ts'
import { findStartedSignIn } from './startedSignIns.ts'
import { createTurns } from './turns.ts'

export type ShownMailbox = {
  readList: () => Promise<{ outcome: 'checked'; list: PageList } | ReadFailure>
  readDrafts: () => Promise<SavedDrafts>
  marks: Pick<Store, 'readMarks' | 'changeMark'>
  projectFiles: ProjectFile[]
  contacts: Contact[]
  roles: PersonRole[]
}

type CommonParts = {
  pageDirectory: string
  readCurrentTime: () => Date
  readState: HealthParts['readState']
  log: FastifyBaseLogger
  longestRequestInMilliseconds?: number
}

export type PageServerParts = CommonParts & Omit<ShownMailbox, 'readList'> & { list: Promise<PageList> }

export type PageServerWithSignInParts = CommonParts & {
  settings: ServerSettings
  google: GoogleSignIn
  people: People
  jobs: Pick<Jobs, 'planJob' | 'readJob' | 'readNextDue' | 'readSignOfLife'>
  checkingProgram: CheckingProgram
  checks: Pick<Checks, 'wake' | 'stopCheckOf'>
  makeFinder?: typeof createFinder
}

type RefusedVisitor = { outcome: 'refused'; refusal: Refusal }

type Access = {
  publicAddress: string | null
  trustedProxies: string[]
  findVisitor: (request: FastifyRequest) => Promise<{ outcome: 'known' } | RefusedVisitor | Failure>
  openMailbox: (request: FastifyRequest) => ShownMailbox
  visitorQuestions: VisitorQuestions
}

const LONGEST_REQUEST_IN_MILLISECONDS = 30_000
const LOOKS_PER_LONGEST_REQUEST = 6
const LONGEST_WAIT_FOR_ANSWERS_IN_MILLISECONDS = 3_000
const PAUSE_BETWEEN_LOOKS_IN_MILLISECONDS = 100
const NO_CHECKS: Pick<HealthParts, 'readNextDue' | 'readSignOfLife' | 'settings'> = {
  readNextDue: async () => ({ outcome: 'read', nextDueAt: null }),
  readSignOfLife: null,
  settings: { checkEveryMinutes: 0 },
}
const NOBODY_SIGNS_IN: VisitorQuestions = {
  answersStartedSignIn: () => false,
  hasSessionCookie: () => false,
  wasSessionJustKnown: () => false,
}
const NOBODY_KNOWN = 'A mailbox was asked for without a session'

const describeRequest = ({
  method = '',
  url = '',
  headers,
}: Pick<IncomingMessage, 'method' | 'url' | 'headers'>): PageRequest => ({
  method,
  path: url,
  host: headers.host,
  origin: headers.origin,
  fetchSite: headers['sec-fetch-site'],
  contentType: headers['content-type'],
})

const readShownPerson = ({ headers }: FastifyRequest): string | undefined => {
  const shown = headers[SHOWN_PERSON_HEADER]
  return Array.isArray(shown) ? shown.join() : shown
}

const refuse = (reply: FastifyReply, { status, text }: Refusal): FastifyReply =>
  reply.code(status).headers(SECURITY_HEADERS).type(PLAIN_TEXT).send(text)

const reportFailedAnswer = ({ log, routeOptions }: FastifyRequest, cause: string): void =>
  createReport(log)(describeFailedAnswer(routeOptions.url ?? UNKNOWN_ADDRESS, cause))

const refuseAfterFailure = async (
  request: FastifyRequest,
  reply: FastifyReply,
  failure: ReadFailure,
  findVisitor: Access['findVisitor'],
): Promise<FastifyReply> => {
  const visitor = await findVisitor(request)
  if (visitor.outcome === 'refused') return refuse(reply, visitor.refusal)
  reportFailedAnswer(request, failure.reason)
  return refuse(reply, refuseFailure(failure))
}

const createServer = (
  { pageDirectory, readCurrentTime, log, longestRequestInMilliseconds = LONGEST_REQUEST_IN_MILLISECONDS }: CommonParts,
  { publicAddress, trustedProxies, findVisitor, openMailbox, visitorQuestions }: Access,
): FastifyInstance => {
  const describeSignIn = (hasSession: boolean): SignInState | null =>
    publicAddress === null ? null : { publicAddress, hasSession }

  const answerError = (error: unknown, request: FastifyRequest, hasSession: boolean): Refusal => {
    const refusal =
      chooseRefusal(describeRequest(request.raw), describeSignIn(hasSession)) ??
      refuseFailedAnswer((error as ServerError).statusCode)
    if (refusal.status === 500) reportFailedAnswer(request, nameError(error))
    return refusal
  }

  const server = fastify({
    loggerInstance: log,
    logController: new OneLinePerRequest(),
    genReqId: makeRequestId,
    trustProxy: trustedProxies.length > 0 && trustedProxies,
    return503OnClosing: false,
    requestTimeout: longestRequestInMilliseconds,
    http: {
      requireHostHeader: false,
      headersTimeout: longestRequestInMilliseconds,
      connectionsCheckingInterval: longestRequestInMilliseconds / LOOKS_PER_LONGEST_REQUEST,
    },
    frameworkErrors: (error, request, reply) => refuse(reply, answerError(error, request, false)),
    clientErrorHandler: (_error, socket) => {
      if (!socket.writable) return socket.destroy()
      socket.end(writeBrokenRequestAnswer(), () => socket.destroy())
      createReport(log)(BROKEN_REQUEST_REFUSED)
    },
  })

  server.server.on('checkExpectation', (request, response) => {
    const { status, text } = refuseExpectation(describeRequest(request), publicAddress)
    response.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': PLAIN_TEXT }).end(text)
    logAnswerWithoutRoute(log, request, status)
  })
  server.register(fastifyCookie)
  const findSecondsToWait = addAddressLimits(server, visitorQuestions)
  const securityHeaders = buildSecurityHeaders(publicAddress)
  server.addHook('onRequest', async (request, reply) => {
    reply.headers(securityHeaders)
    const asked = describeRequest(request.raw)
    const refusal = chooseRefusal(asked, describeSignIn(true))
    if (refusal) return refuse(reply, refusal)
    const secondsToWait = await findSecondsToWait(request)
    if (secondsToWait !== null) return refuse(reply.header('Retry-After', secondsToWait), TOO_MANY_REQUESTS)
    if (!needsSession(asked.path)) return
    const visitor = await findVisitor(request)
    if (visitor.outcome === 'failed') return refuseAfterFailure(request, reply, visitor, findVisitor)
    if (visitor.outcome === 'refused') return refuse(reply, visitor.refusal)
  })
  server.setNotFoundHandler((_request, reply) => refuse(reply, NOT_FOUND))
  server.setErrorHandler((error, request, reply) => refuse(reply, answerError(error, request, true)))

  server.register(fastifyStatic, {
    root: pageDirectory,
    acceptRanges: false,
    cacheControl: false,
    etag: false,
    lastModified: false,
  })
  server.get(LIST_PATH, async (request, reply) => {
    const read = await openMailbox(request).readList()
    return read.outcome === 'failed' ? refuseAfterFailure(request, reply, read, findVisitor) : read.list
  })
  server.get(DRAFTS_PATH, async (request, reply) => {
    const { readList, readDrafts, projectFiles, contacts, roles } = openMailbox(request)
    const read = await readList()
    if (read.outcome === 'failed') return refuseAfterFailure(request, reply, read, findVisitor)
    const { items, threads } = read.list
    return buildPageDrafts(await readDrafts(), { items, threads, files: projectFiles, contacts, roles })
  })
  server.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    async (_request: FastifyRequest, body: string) => body,
  )
  server.get(MARKS_PATH, async (request) => {
    const read = await openMailbox(request).marks.readMarks()
    if (read.outcome === 'failed') reportFailedAnswer(request, read.reason)
    return read
  })
  server.route<{ Body: string }>({
    method: ['PUT', 'DELETE'],
    url: MARKS_PATH,
    bodyLimit: LARGEST_CHANGE_IN_BYTES,
    handler: async (request, reply) => {
      const wish = readMarkWish(request.method, request.body)
      if (wish === null) return refuse(reply, UNREADABLE_CHANGE)
      const { readList, marks } = openMailbox(request)
      const read = await readList()
      if (read.outcome === 'failed') return refuseAfterFailure(request, reply, read, findVisitor)
      if (!hasQuestion(read.list, wish.questionId)) return refuse(reply, UNKNOWN_QUESTION)
      const changed = await marks.changeMark({ ...wish, changedAt: readCurrentTime().toISOString() })
      if (changed.outcome !== 'failed') return changed
      const visitor = await findVisitor(request)
      if (visitor.outcome === 'refused') return refuse(reply, visitor.refusal)
      reportFailedAnswer(request, changed.reason)
      return changed
    },
  })
  return server
}

export const createPageServer = ({ list, ...parts }: PageServerParts): FastifyInstance => {
  const mailbox: ShownMailbox = { ...parts, readList: async () => ({ outcome: 'checked', list: await list }) }
  const server = createServer(parts, {
    publicAddress: null,
    trustedProxies: [],
    findVisitor: async () => ({ outcome: 'known' }),
    openMailbox: () => mailbox,
    visitorQuestions: NOBODY_SIGNS_IN,
  })
  addHealthRoutes(server, { ...parts, ...NO_CHECKS })
  server.get(SESSION_PATH, async () => NO_SIGN_IN_NEEDED)
  return server
}

export const createPageServerWithSignIn = (parts: PageServerWithSignInParts): FastifyInstance => {
  const { settings } = parts
  const sessions = createSessions(parts)
  const personChecks = createPersonChecks(parts)
  const takeTurn = createTurns()
  const openReservations = new Set<HighestPrice>()
  const emailUse = describeEmailUse(settings)
  const people = new WeakMap<FastifyRequest, SignedInPerson>()

  const readPerson = (request: FastifyRequest): SignedInPerson => {
    const person = people.get(request)
    if (person === undefined) throw new Error(NOBODY_KNOWN)
    return person
  }

  const findVisitor: Access['findVisitor'] = async (request) => {
    const visitor = await sessions.findVisitor(request)
    if (visitor.outcome === 'failed') return visitor
    if (visitor.outcome === 'no-session') return { outcome: 'refused', refusal: NO_SESSION }
    const refusal = refuseOtherPerson(request.method, readShownPerson(request), visitor.person.personId)
    if (refusal) return { outcome: 'refused', refusal }
    people.set(request, visitor.person)
    return { outcome: 'known' }
  }

  const server = createServer(parts, {
    publicAddress: settings.publicAddress,
    trustedProxies: settings.trustedProxies,
    findVisitor,
    openMailbox: (request) =>
      openPersonMailbox(readPerson(request), {
        ...parts,
        reportFailure: createReport(request.log),
        takeTurn,
        openReservations,
      }),
    visitorQuestions: {
      answersStartedSignIn: (request) => findStartedSignIn(request, settings) !== null,
      hasSessionCookie: sessions.hasCookie,
      wasSessionJustKnown: sessions.wasJustKnown,
    },
  })
  addHealthRoutes(server, {
    ...parts,
    readNextDue: parts.jobs.readNextDue,
    readSignOfLife: parts.checkingProgram === 'worker' ? parts.jobs.readSignOfLife : null,
  })
  addSignInRoutes(server, { ...parts, sessions, personChecks })
  server.get(SESSION_PATH, async (request, reply) => {
    const visitor = await sessions.findVisitor(request)
    if (visitor.outcome === 'failed') return refuseAfterFailure(request, reply, visitor, findVisitor)
    if (visitor.outcome === 'no-session') return needSignIn(emailUse)
    const { personId, address } = visitor.person
    const described = await personChecks.describe(personId)
    if (described.outcome === 'failed') return refuseAfterFailure(request, reply, described, findVisitor)
    return { outcome: 'signed-in', personId, address, emailUse, mailbox: described.mailbox }
  })
  server.post(FETCH_PATH, async (request, reply) => {
    const started = await personChecks.start(readPerson(request).personId)
    return started.outcome === 'failed' ? refuseAfterFailure(request, reply, started, findVisitor) : started
  })
  server.delete(ACCOUNT_PATH, async (request, reply) => {
    const deleted = await deletePerson(readPerson(request).personId, {
      ...parts,
      reportFailure: createReport(request.log),
    })
    if (deleted.outcome === 'failed') return refuseAfterFailure(request, reply, deleted, findVisitor)
    reply.clearCookie(SESSION_COOKIE.name, SESSION_COOKIE.attributes)
    return deleted
  })
  server.post(SIGN_OUT_PATH, async (request, reply) => {
    const ended = await sessions.end(request, reply)
    return ended.outcome === 'failed' ? refuseAfterFailure(request, reply, ended, findVisitor) : needSignIn(emailUse)
  })
  return server
}

export type StartOutcome = { outcome: 'started' } | { outcome: 'failed'; reason: string }

export const startServer = async (
  server: FastifyInstance,
  port: number,
  listenAddress = LOCAL_ADDRESS,
): Promise<StartOutcome> => {
  try {
    await server.listen({ port, host: listenAddress })
    return { outcome: 'started' }
  } catch (error) {
    return { outcome: 'failed', reason: nameError(error) }
  }
}

export const stopServer = async (
  server: FastifyInstance,
  longestWaitForAnswers = LONGEST_WAIT_FOR_ANSWERS_IN_MILLISECONDS,
): Promise<void> => {
  const { server: connections } = server
  const closeAnswered = setInterval(() => connections.closeIdleConnections(), PAUSE_BETWEEN_LOOKS_IN_MILLISECONDS)
  const closeAll = setTimeout(() => connections.closeAllConnections(), longestWaitForAnswers)
  await server.close()
  clearInterval(closeAnswered)
  clearTimeout(closeAll)
}

export const isPageBuilt = async (pageDirectory: string): Promise<boolean> => {
  try {
    await access(join(pageDirectory, 'index.html'))
    return true
  } catch {
    return false
  }
}
