import { randomBytes } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Failure } from '@open-requests/core/commandResult'
import type { SignedInPerson } from '@open-requests/core/people'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import {
  decideVisit,
  forgetSession,
  rememberSession,
  SESSION_COOKIE,
  wasJustKnown,
  type KnownSession,
} from '@open-requests/core/session'
import { hashSecret } from '@open-requests/store/hashes'
import type { People } from '@open-requests/store/people'
import type { Saved } from '@open-requests/store/store'

export type SessionParts = {
  people: Pick<People, 'readSession' | 'touchSession' | 'startSession' | 'endSession'>
  settings: Pick<ServerSettings, 'signInAddresses'>
  readCurrentTime: () => Date
}

export type Visitor = { outcome: 'known'; person: SignedInPerson } | { outcome: 'no-session' }

export type Sessions = {
  hasCookie: (request: FastifyRequest) => boolean
  wasJustKnown: (request: FastifyRequest) => boolean
  findVisitor: (request: FastifyRequest) => Promise<Visitor | Failure>
  start: (reply: FastifyReply, personId: string) => Promise<Saved | Failure>
  end: (request: FastifyRequest, reply: FastifyReply) => Promise<Saved | Failure>
}

const TOKEN_LENGTH_IN_BYTES = 32
const NO_VISITOR = { outcome: 'no-session' } as const
const SAVED = { outcome: 'saved' } as const

const readTokenHash = ({ cookies }: FastifyRequest): string | null => {
  const token = cookies[SESSION_COOKIE.name]
  return token ? hashSecret(token) : null
}

export const createSessions = ({ people, settings, readCurrentTime }: SessionParts): Sessions => {
  let knownSessions: KnownSession[] = []

  const remember = (tokenHash: string): void => {
    knownSessions = rememberSession(knownSessions, tokenHash, readCurrentTime())
  }
  const forget = (tokenHash: string): void => {
    knownSessions = forgetSession(knownSessions, tokenHash)
  }

  return {
    hasCookie: (request) => readTokenHash(request) !== null,
    wasJustKnown: (request) => {
      const tokenHash = readTokenHash(request)
      return tokenHash !== null && wasJustKnown(knownSessions, tokenHash, readCurrentTime())
    },
    findVisitor: async (request) => {
      const tokenHash = readTokenHash(request)
      if (tokenHash === null) return NO_VISITOR
      const visit = await people.readSession(tokenHash)
      if (visit.outcome === 'failed') return visit
      if (visit.outcome === 'missing') {
        forget(tokenHash)
        return NO_VISITOR
      }
      const now = readCurrentTime()
      const decision = decideVisit(visit, settings, now)
      if (decision.outcome === 'ended') {
        forget(tokenHash)
        const ended = await people.endSession(tokenHash)
        return ended.outcome === 'failed' ? ended : NO_VISITOR
      }
      remember(tokenHash)
      const used = decision.mustWriteUse ? await people.touchSession(tokenHash, now.toISOString()) : SAVED
      return used.outcome === 'failed' ? used : { outcome: 'known', person: visit.person }
    },
    start: async (reply, personId) => {
      const token = randomBytes(TOKEN_LENGTH_IN_BYTES).toString('base64url')
      const tokenHash = hashSecret(token)
      const started = await people.startSession(personId, tokenHash, readCurrentTime().toISOString())
      if (started.outcome !== 'saved') return started
      remember(tokenHash)
      reply.setCookie(SESSION_COOKIE.name, token, SESSION_COOKIE.attributes)
      return started
    },
    end: async (request, reply) => {
      const tokenHash = readTokenHash(request)
      if (tokenHash === null) return SAVED
      const ended = await people.endSession(tokenHash)
      if (ended.outcome !== 'saved') return ended
      forget(tokenHash)
      reply.clearCookie(SESSION_COOKIE.name, SESSION_COOKIE.attributes)
      return ended
    },
  }
}
