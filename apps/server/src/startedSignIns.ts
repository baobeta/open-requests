import type { FastifyRequest } from 'fastify'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { ATTEMPT_COOKIE } from '@open-requests/core/session'
import { readAnswerQuery } from '@open-requests/core/signIn'
import { takeSignIn, type SignInAttempt, type UsedSignIn } from '@open-requests/core/signInAttempt'
import { isSameSecret } from '@open-requests/store/hashes'
import { openAttempt } from '@open-requests/store/sealedAttempt'

type TokenKeys = Pick<ServerSettings, 'tokenKey' | 'tokenKeyBefore'>

export type TakeOnce = (attempt: SignInAttempt, now: Date) => boolean

export const findStartedSignIn = (
  { query, cookies }: Pick<FastifyRequest, 'query' | 'cookies'>,
  keys: TokenKeys,
): SignInAttempt | null => {
  const attempt = openAttempt(cookies[ATTEMPT_COOKIE.name] ?? '', keys)
  const { state } = readAnswerQuery(query)
  return attempt !== null && isSameSecret(attempt.state, state ?? '') ? attempt : null
}

export const createTakeOnce = (): TakeOnce => {
  let remembered: UsedSignIn[] = []
  return ({ state }, now) => {
    const { isFirstUse, used } = takeSignIn(remembered, state, now)
    remembered = used
    return isFirstUse
  }
}
