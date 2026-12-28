import { z } from 'zod'
import { CONNECT_AGAIN } from './gmailSignIn.ts'
import { countOf } from './wording.ts'

export type GoogleProblem = { status?: number | undefined; code?: string | undefined; answer?: unknown }

export type KindOfProblem = 'too-fast' | 'client' | 'disabled' | 'firm' | 'sign-in' | 'unreachable'

export const MOST_PAUSES_IN_A_ROW = 3
export const PAUSE_IN_MINUTES = 1
export const LONGEST_ANSWER_OF_GOOGLE_IN_SECONDS = 10
export const OUT_OF_TIME = 'TimeoutError'

const TOO_MANY_REQUESTS = 429
const NOT_SIGNED_IN = 401
const KNOWN_FORM_OF_A_CODE = /^[\w-]{1,40}$/

const SPEED_REASONS = ['userRateLimitExceeded', 'rateLimitExceeded', 'RATE_LIMIT_EXCEEDED']
const CLIENT_REASONS = ['invalid_client', 'unauthorized_client', 'deleted_client']
const SIGN_IN_REASONS = ['invalid_grant', 'insufficientPermissions', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT']
const DISABLED_REASONS = ['accessNotConfigured', 'SERVICE_DISABLED']
const FIRM_REASONS = ['domainPolicy', 'admin_policy_enforced']
const WITHDRAWN_REASONS = ['invalid_token']

const reasonsSchema = z.array(z.object({ reason: z.string().optional() })).optional()

const answerSchema = z.object({
  error: z.union([
    z.string().transform((reason) => [reason]),
    z
      .object({ errors: reasonsSchema, details: reasonsSchema })
      .transform(({ errors = [], details = [] }) => [...errors, ...details].flatMap(({ reason }) => reason ?? [])),
  ]),
})

const readReasons = ({ answer }: GoogleProblem): string[] => answerSchema.safeParse(answer).data?.error ?? []

const hasReason = (problem: GoogleProblem, knownReasons: string[]): boolean =>
  readReasons(problem).some((reason) => knownReasons.includes(reason))

export const mustWaitForGoogle = (problem: GoogleProblem): boolean =>
  problem.status === TOO_MANY_REQUESTS || hasReason(problem, SPEED_REASONS)

const nameProblem = ({ status, code }: GoogleProblem): string => {
  if (status !== undefined) return String(status)
  return code !== undefined && KNOWN_FORM_OF_A_CODE.test(code) ? code : 'unknown error'
}

export const nameCauseAtGoogle = (problem: GoogleProblem): string =>
  [nameProblem(problem), ...readReasons(problem).filter((reason) => KNOWN_FORM_OF_A_CODE.test(reason))].join(' ')

export const isAlreadyWithdrawn = (problem: GoogleProblem): boolean => hasReason(problem, WITHDRAWN_REASONS)

export const findKindOfProblem = (problem: GoogleProblem): KindOfProblem => {
  if (mustWaitForGoogle(problem)) return 'too-fast'
  if (hasReason(problem, CLIENT_REASONS)) return 'client'
  if (hasReason(problem, DISABLED_REASONS)) return 'disabled'
  if (hasReason(problem, FIRM_REASONS)) return 'firm'
  return problem.status === NOT_SIGNED_IN || hasReason(problem, SIGN_IN_REASONS) ? 'sign-in' : 'unreachable'
}

export const needsNewSignIn = (problem: GoogleProblem): boolean => findKindOfProblem(problem) === 'sign-in'

export const describeGoogleProblem = (problem: GoogleProblem): string => {
  switch (findKindOfProblem(problem)) {
    case 'too-fast':
      return 'Google limits how many emails can be read per minute. Try again in a few minutes, or use a smaller --limit'
    case 'client':
      return `Google does not accept this client. Check GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the .env file. ${CONNECT_AGAIN}`
    case 'disabled':
      return 'The Gmail API is not enabled in your Google Cloud project. Enable the Gmail API, wait a few minutes and try again'
    case 'firm':
      return 'Your firm does not allow this tool to read Gmail. Ask the administrator of your Google accounts'
    case 'sign-in':
      return `Google no longer accepts the saved sign-in. ${CONNECT_AGAIN}`
    case 'unreachable':
      return `Google could not be reached or did not answer as expected (${nameProblem(problem)}). Try again later`
  }
}

export const PAUSE_NOTICE = `Google limits how many emails can be read per minute. Waiting ${countOf(PAUSE_IN_MINUTES, 'minute')}`
