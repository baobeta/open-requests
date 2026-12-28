import type { FastifyInstance, FastifyReply } from 'fastify'
import { SIGN_IN_ANSWER_PATH, SIGN_IN_PATH } from '@open-requests/core/localServer'
import { reportProblemOfFetch } from '@open-requests/core/personFetch'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { ATTEMPT_COOKIE } from '@open-requests/core/session'
import {
  belongsToThisBrowser,
  decideWithoutToken,
  describeRefusedAddress,
  readAnswerQuery,
  readSignInAnswer,
  reportRefusal,
  type Refused,
} from '@open-requests/core/signIn'
import type { GoogleSignIn } from '@open-requests/gmail/googleClient'
import { hashSecret } from '@open-requests/store/hashes'
import type { People } from '@open-requests/store/people'
import { sealToken } from '@open-requests/store/sealedToken'
import type { PersonFetches } from './personFetches.ts'
import type { Sessions } from './sessions.ts'

export type SignInParts = {
  google: Pick<GoogleSignIn, 'start' | 'finish'>
  people: Pick<People, 'saveAttempt' | 'takeAttempt' | 'signIn'>
  settings: Pick<ServerSettings, 'tokenKey'>
  sessions: Sessions
  fetches: Pick<PersonFetches, 'start'>
  readCurrentTime: () => Date
  reportFailure: (description: string) => void
}

const PAGE = '/'
const WITHOUT_HEADERS_ONLY = { exposeHeadRoute: false }

const refuseAfterFailure = (cause: string): Refused => ({ outcome: 'refused', refusal: 'server-problem', cause })

export const addSignInRoutes = (
  server: FastifyInstance,
  { google, people, settings, sessions, fetches, readCurrentTime, reportFailure }: SignInParts,
): void => {
  const refuseSignIn = (reply: FastifyReply, refused: Refused): FastifyReply => {
    reportFailure(reportRefusal(refused))
    return reply.redirect(describeRefusedAddress(refused))
  }

  const goToGoogle = async (reply: FastifyReply, asksForPermission: boolean): Promise<FastifyReply> => {
    const { address, state, nonce, codeVerifier } = await google.start(asksForPermission)
    const saved = await people.saveAttempt({
      stateHash: hashSecret(state),
      codeVerifier,
      nonce,
      askedForPermission: asksForPermission,
      createdAt: readCurrentTime().toISOString(),
    })
    if (saved.outcome === 'failed') return refuseSignIn(reply, refuseAfterFailure(saved.reason))
    return reply.setCookie(ATTEMPT_COOKIE.name, state, ATTEMPT_COOKIE.attributes).redirect(address)
  }

  server.get(SIGN_IN_PATH, WITHOUT_HEADERS_ONLY, (_request, reply) => goToGoogle(reply, false))

  server.get(SIGN_IN_ANSWER_PATH, WITHOUT_HEADERS_ONLY, async (request, reply) => {
    const { [ATTEMPT_COOKIE.name]: stateInCookie = '' } = request.cookies
    const answer = readAnswerQuery(request.query, stateInCookie)
    const taken = belongsToThisBrowser(answer) ? await people.takeAttempt(hashSecret(stateInCookie)) : null
    if (taken !== null) reply.clearCookie(ATTEMPT_COOKIE.name, ATTEMPT_COOKIE.attributes)
    if (taken?.outcome === 'failed') return refuseSignIn(reply, refuseAfterFailure(taken.reason))

    const read = readSignInAnswer(answer, taken?.outcome === 'taken' ? taken.attempt : null, readCurrentTime())
    if (read.outcome === 'refused') return refuseSignIn(reply, read)
    const finished = await google.finish(read.code, read.attempt)
    if (finished.outcome === 'refused') return refuseSignIn(reply, finished)

    const { identity, refreshToken } = finished
    const seal =
      refreshToken === null ? null : (personId: string) => sealToken(refreshToken, personId, settings.tokenKey)
    const signedIn = await people.signIn(identity, seal, readCurrentTime().toISOString())
    if (signedIn.outcome === 'failed') return refuseSignIn(reply, refuseAfterFailure(signedIn.reason))
    if (signedIn.outcome === 'no-token') {
      const decision = decideWithoutToken(read.attempt)
      return decision.outcome === 'refused' ? refuseSignIn(reply, decision) : goToGoogle(reply, true)
    }

    const ended = await sessions.end(request, reply)
    if (ended.outcome === 'failed') return refuseSignIn(reply, refuseAfterFailure(ended.reason))
    const started = await sessions.start(reply, signedIn.person.personId)
    if (started.outcome === 'failed') return refuseSignIn(reply, refuseAfterFailure(started.reason))
    const fetching = await fetches.start(signedIn.person.personId)
    if (fetching.outcome === 'failed') reportFailure(reportProblemOfFetch(fetching.reason))
    return reply.redirect(PAGE)
  })
}
