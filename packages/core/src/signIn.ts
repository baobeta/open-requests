import { z } from 'zod'
import {
  PERMISSION_IN_ADDRESS,
  REFUSAL_IN_ADDRESS,
  type PermissionAfterRefusal,
  type SignInRefusal,
} from './accountView.ts'
import { isSameAddress } from './addresses.ts'
import {
  GMAIL_READ_ONLY_SCOPE,
  LONGEST_SIGN_IN_IN_MINUTES,
  PERMISSIONS_AT_GOOGLE,
  readGrantParts,
} from './gmailSignIn.ts'
import { SIGN_IN_ANSWER_PATH } from './localServer.ts'
import { nameCauseAtGoogle, type GoogleProblem } from './googleProblem.ts'
import type { GoogleIdentity, SignInAttempt } from './people.ts'
import type { ServerSettings } from './serverSettings.ts'

export type SignInSecrets = { state: string; nonce: string; codeChallenge: string }

export type SignInWish = SignInSecrets & { redirectAddress: string; scopes: string[]; asksForPermission: boolean }

export type SignInAnswer = {
  state: string | null
  stateInCookie: string | null
  code: string | null
  error: string | null
}

export type Refused = {
  outcome: 'refused'
  refusal: SignInRefusal
  cause?: string
  subject?: string
  permission?: PermissionAfterRefusal
}

export type Withdrawal = { outcome: 'withdrawn' } | { outcome: 'failed'; cause: string }

export type Grant = { refreshToken: string | null }

const PERMISSION_STAYS = `the permission stays at Google until the person removes it at ${PERMISSIONS_AT_GOOGLE}`
const SCOPES = ['openid', 'email', GMAIL_READ_ONLY_SCOPE]
const REFUSED_BY_PERSON = 'access_denied'
const ONLY_ASCII = /^[!-~]+$/
const LONGEST_SIGN_IN_IN_MILLISECONDS = LONGEST_SIGN_IN_IN_MINUTES * 60_000

const refuse = (refusal: SignInRefusal): Refused => ({ outcome: 'refused', refusal })

export const describeReturnAddress = ({ publicAddress }: Pick<ServerSettings, 'publicAddress'>): string =>
  `${publicAddress}${SIGN_IN_ANSWER_PATH}`

export const buildSignInWish = (
  settings: Pick<ServerSettings, 'publicAddress'>,
  { state, nonce, codeChallenge }: SignInSecrets,
  asksForPermission: boolean,
): SignInWish => ({
  redirectAddress: describeReturnAddress(settings),
  scopes: SCOPES,
  asksForPermission,
  state,
  nonce,
  codeChallenge,
})

const textSchema = z.string().min(1).nullable().catch(null)
const answerQuerySchema = z
  .object({ state: textSchema.default(null), code: textSchema.default(null), error: textSchema.default(null) })
  .catch({ state: null, code: null, error: null })

export const readAnswerQuery = (query: unknown, stateInCookie: string | undefined): SignInAnswer => ({
  ...answerQuerySchema.parse(query),
  stateInCookie: stateInCookie ?? null,
})

export const belongsToThisBrowser = ({ state, stateInCookie }: SignInAnswer): boolean =>
  Boolean(state) && state === stateInCookie

const isInTime = ({ createdAt }: SignInAttempt, now: Date): boolean =>
  now.getTime() - Date.parse(createdAt) <= LONGEST_SIGN_IN_IN_MILLISECONDS

export const readSignInAnswer = (
  answer: SignInAnswer,
  attempt: SignInAttempt | null,
  now: Date,
): { outcome: 'code'; code: string; attempt: SignInAttempt } | Refused => {
  const { code, error } = answer
  if (attempt === null || !belongsToThisBrowser(answer)) return refuse('other-sign-in')
  if (!isInTime(attempt, now)) return refuse('too-late')
  if (error !== null) return refuse(error === REFUSED_BY_PERSON ? 'refused-by-person' : 'google-problem')
  return code ? { outcome: 'code', code, attempt } : refuse('other-sign-in')
}

export const refuseAfterProblem = (problem: GoogleProblem): Refused => ({
  ...refuse('google-problem'),
  cause: nameCauseAtGoogle(problem),
})

export const refuseIdentity = (problem: GoogleProblem): Refused =>
  problem.status === undefined && problem.code === undefined
    ? refuse('identity-not-accepted')
    : refuseAfterProblem(problem)

const REFUSALS_THAT_MAY_PASS: SignInRefusal[] = ['google-problem', 'server-problem']

export const mustWithdrawPermission = ({ refusal }: Refused, isNewPermission: boolean): boolean =>
  isNewPermission || !REFUSALS_THAT_MAY_PASS.includes(refusal)

export const describeWithdrawal = (refused: Refused, withdrawal: Withdrawal): Refused => {
  if (withdrawal.outcome === 'withdrawn') return { ...refused, permission: 'ended' }
  const causes = [refused.cause, PERMISSION_STAYS, withdrawal.cause]
  return { ...refused, permission: 'stays', cause: causes.filter((cause) => cause !== undefined).join(', ') }
}

export const tellEndedPermission = ({ permission, ...refused }: Refused, hadPermissionHere: boolean): Refused =>
  permission === undefined || (permission === 'ended' && !hadPermissionHere) ? refused : { ...refused, permission }

const claimsSchema = z.object({
  sub: z.string().min(1),
  email: z.string().min(1),
  email_verified: z.unknown(),
  nonce: z.string().min(1),
  hd: z.string().nullish(),
})

export const readIdentity = (
  claims: unknown,
  { nonce }: Pick<SignInAttempt, 'nonce'>,
): { outcome: 'read'; identity: GoogleIdentity } | Refused => {
  const { data } = claimsSchema.safeParse(claims)
  if (data === undefined || data.nonce !== nonce) return refuse('identity-not-accepted')
  if (data.email_verified !== true) return refuse('address-not-verified')
  return { outcome: 'read', identity: { subject: data.sub, address: data.email, domain: data.hd ?? null } }
}

export const decideSignIn = (
  { address }: Pick<GoogleIdentity, 'address'>,
  { signInAddresses }: Pick<ServerSettings, 'signInAddresses'>,
): { outcome: 'allowed' } | Refused =>
  ONLY_ASCII.test(address) && signInAddresses.some((allowed) => isSameAddress(allowed, address))
    ? { outcome: 'allowed' }
    : refuse('not-on-the-list')

export const readGrant = (grant: unknown): ({ outcome: 'read' } & Grant) | Refused => {
  const { mayReadGmail, refreshToken } = readGrantParts(grant)
  return mayReadGmail ? { outcome: 'read', refreshToken } : refuse('no-gmail-permission')
}

export const decideWithoutToken = ({
  askedForPermission,
}: Pick<SignInAttempt, 'askedForPermission'>): { outcome: 'ask-for-permission' } | Refused =>
  askedForPermission ? refuse('no-lasting-permission') : { outcome: 'ask-for-permission' }

export const describeRefusedAddress = ({ refusal, permission }: Refused): string =>
  permission === undefined
    ? `/?${REFUSAL_IN_ADDRESS}=${refusal}`
    : `/?${REFUSAL_IN_ADDRESS}=${refusal}&${PERMISSION_IN_ADDRESS}=${permission}`

export const reportRefusal = ({ refusal, cause }: Refused): string =>
  `A sign-in was refused (${cause === undefined ? refusal : `${refusal}, ${cause}`})`

export const reportEndedPermission = (cause: string): string =>
  `The next fetch of a person will fail, because the permission at Google has ended (${cause})`
