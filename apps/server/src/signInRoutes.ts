import type { FastifyInstance, FastifyReply } from 'fastify'
import { SIGN_IN_ANSWER_PATH, SIGN_IN_PATH } from '@open-requests/core/localServer'
import { reportLostDatabase } from '@open-requests/core/mailboxCheck'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { ATTEMPT_COOKIE } from '@open-requests/core/session'
import {
  belongsToThisBrowser,
  decideWithoutToken,
  describeRefusedAddress,
  describeWithdrawal,
  readAnswerQuery,
  readSignInAnswer,
  reportEndedPermission,
  reportRefusal,
  tellEndedPermission,
  type Refused,
} from '@open-requests/core/signIn'
import type { GoogleSignIn } from '@open-requests/gmail/googleClient'
import { hashSecret } from '@open-requests/store/hashes'
import type { NewToken, People, SavedToken } from '@open-requests/store/people'
import { openToken, sealToken } from '@open-requests/store/sealedToken'
import { createReport, type Report } from '@open-requests/sync/programLog'
import type { PersonChecks } from './personChecks.ts'
import type { Sessions } from './sessions.ts'

export type SignInParts = {
  google: Pick<GoogleSignIn, 'start' | 'finish' | 'revokeAccess'>
  people: Pick<People, 'saveAttempt' | 'takeAttempt' | 'signIn' | 'requireSignIn'>
  settings: Pick<ServerSettings, 'tokenKey' | 'tokenKeyBefore'>
  sessions: Sessions
  personChecks: Pick<PersonChecks, 'planAfterSignIn'>
  readCurrentTime: () => Date
}

const PAGE = '/'
const WITHOUT_HEADERS_ONLY = { exposeHeadRoute: false }

const refuseAfterFailure = (cause: string): Refused => ({ outcome: 'refused', refusal: 'server-problem', cause })

export const addSignInRoutes = (
  server: FastifyInstance,
  { google, people, settings, sessions, personChecks, readCurrentTime }: SignInParts,
): void => {
  const reportFor = ({ request }: FastifyReply): Report => createReport(request.log)

  const refuseSignIn = (reply: FastifyReply, refused: Refused): FastifyReply => {
    reportFor(reply)(reportRefusal(refused))
    return reply.redirect(describeRefusedAddress(refused))
  }

  const refuseAndRemember = async (reply: FastifyReply, refused: Refused): Promise<FastifyReply> => {
    const { permission, subject } = refused
    if (permission !== 'ended' || subject === undefined) return refuseSignIn(reply, tellEndedPermission(refused, false))
    const remembered = await people.requireSignIn(subject)
    if (remembered.outcome === 'failed') reportFor(reply)(reportEndedPermission(remembered.reason))
    return refuseSignIn(reply, tellEndedPermission(refused, remembered.outcome === 'saved'))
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
    if (finished.outcome === 'refused') return refuseAndRemember(reply, finished)

    const { identity, refreshToken } = finished
    const refuseAfterGrant = async (cause: string): Promise<FastifyReply> => {
      const refused = { ...refuseAfterFailure(cause), subject: identity.subject }
      if (refreshToken === null) return refuseSignIn(reply, refused)
      return refuseAndRemember(reply, describeWithdrawal(refused, await google.revokeAccess(refreshToken)))
    }
    const token: NewToken | SavedToken =
      refreshToken === null
        ? { canOpen: (sealedToken, personId) => openToken(sealedToken, personId, settings).outcome === 'opened' }
        : { seal: (personId) => sealToken(refreshToken, personId, settings.tokenKey) }
    const signedIn = await people.signIn(identity, token, readCurrentTime().toISOString())
    if (signedIn.outcome === 'failed') return refuseAfterGrant(signedIn.reason)
    if (signedIn.outcome === 'no-token') {
      const decision = decideWithoutToken(read.attempt)
      return decision.outcome === 'refused' ? refuseSignIn(reply, decision) : goToGoogle(reply, true)
    }

    const ended = await sessions.end(request, reply)
    if (ended.outcome === 'failed') return refuseAfterGrant(ended.reason)
    const started = await sessions.start(reply, signedIn.person.personId)
    if (started.outcome === 'failed') return refuseAfterGrant(started.reason)
    const planned = await personChecks.planAfterSignIn(signedIn.person.personId)
    if (planned.outcome === 'failed') reportFor(reply)(reportLostDatabase('plan-checks', planned))
    return reply.redirect(PAGE)
  })
}
