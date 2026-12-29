import fastifyRateLimit from '@fastify/rate-limit'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { chooseLimit, MOST_REQUESTS_PER_MINUTE, type LimitName } from '@open-requests/core/localServer'

const ONE_MINUTE_IN_MILLISECONDS = 60_000

type Limiter = ReturnType<FastifyInstance['createRateLimit']>

export const addAddressLimits = (
  server: FastifyInstance,
  answersStartedSignIn: (request: FastifyRequest) => boolean,
): ((request: FastifyRequest) => Promise<number | null>) => {
  const limiters: Partial<Record<LimitName, Limiter>> = {}
  server.register(fastifyRateLimit, { global: false })
  server.after(() => {
    const limit = (max: number): Limiter => server.createRateLimit({ max, timeWindow: ONE_MINUTE_IN_MILLISECONDS })
    limiters['sign-in'] = limit(MOST_REQUESTS_PER_MINUTE['sign-in'])
    limiters.change = limit(MOST_REQUESTS_PER_MINUTE.change)
    limiters.health = limit(MOST_REQUESTS_PER_MINUTE.health)
  })
  return async (request) => {
    const name = chooseLimit({
      method: request.method,
      path: request.raw.url ?? '',
      answersStartedSignIn: answersStartedSignIn(request),
    })
    const counted = name === null ? null : await limiters[name]?.(request)
    return counted && !counted.isAllowed && counted.isExceeded ? counted.ttlInSeconds : null
  }
}
