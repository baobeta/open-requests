import fastifyRateLimit from '@fastify/rate-limit'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import {
  chooseLimit,
  LIMIT_FOR_UNKNOWN_SESSIONS,
  MOST_REQUESTS_PER_MINUTE,
  type LimitName,
} from '@open-requests/core/localServer'

const ONE_MINUTE_IN_MILLISECONDS = 60_000

type Limiter = ReturnType<FastifyInstance['createRateLimit']>

type Question = (request: FastifyRequest) => boolean

export type VisitorQuestions = { answersStartedSignIn: Question; hasSessionCookie: Question; hasKnownSession: Question }

export const addAddressLimits = (
  server: FastifyInstance,
  { answersStartedSignIn, hasSessionCookie, hasKnownSession }: VisitorQuestions,
): ((request: FastifyRequest) => Promise<number | null>) => {
  const limiters: Partial<Record<LimitName, Limiter>> = {}

  const nameLimit = (request: FastifyRequest): LimitName | null =>
    chooseLimit({
      method: request.method,
      path: request.raw.url ?? '',
      route: request.routeOptions.url,
      answersStartedSignIn: answersStartedSignIn(request),
      hasSessionCookie: hasSessionCookie(request),
    })

  server.register(fastifyRateLimit, { global: false })
  server.after(() => {
    const limit = (max: number): Limiter => server.createRateLimit({ max, timeWindow: ONE_MINUTE_IN_MILLISECONDS })
    limiters['sign-in'] = limit(MOST_REQUESTS_PER_MINUTE['sign-in'])
    limiters.change = limit(MOST_REQUESTS_PER_MINUTE.change)
    limiters.health = limit(MOST_REQUESTS_PER_MINUTE.health)
    limiters[LIMIT_FOR_UNKNOWN_SESSIONS] = limit(MOST_REQUESTS_PER_MINUTE[LIMIT_FOR_UNKNOWN_SESSIONS])
  })
  server.addHook('onResponse', async (request) => {
    if (hasKnownSession(request) && nameLimit(request) === LIMIT_FOR_UNKNOWN_SESSIONS)
      await limiters[LIMIT_FOR_UNKNOWN_SESSIONS]?.(request, { refund: true })
  })
  return async (request) => {
    const name = nameLimit(request)
    const counted = name === null ? null : await limiters[name]?.(request)
    return counted && !counted.isAllowed && counted.isExceeded ? counted.ttlInSeconds : null
  }
}
