import { z } from 'zod'

export type GoogleProblem = { status?: number | undefined; code?: string | undefined; answer?: unknown }

export type KindOfProblem = 'too-fast' | 'client' | 'disabled' | 'firm' | 'sign-in' | 'unreachable'

export const MOST_PAUSES_IN_A_ROW = 3
export const PAUSE_IN_MINUTES = 1
export const LONGEST_ANSWER_OF_GOOGLE_IN_SECONDS = 10
export const OUT_OF_TIME = 'TimeoutError'

const TOO_MANY_REQUESTS = 429
const NOT_SIGNED_IN = 401
const NOT_THERE = 404
const KNOWN_FORM_OF_A_CODE = /^[\w-]{1,40}$/

const SPEED_REASONS = ['userRateLimitExceeded', 'rateLimitExceeded', 'RATE_LIMIT_EXCEEDED']
const CLIENT_REASONS = ['invalid_client', 'unauthorized_client', 'deleted_client']
const SIGN_IN_REASONS = ['invalid_grant', 'insufficientPermissions', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT']
const DISABLED_REASONS = ['accessNotConfigured', 'SERVICE_DISABLED']
const FIRM_REASONS = ['domainPolicy', 'admin_policy_enforced']
const WITHDRAWN_REASONS = ['invalid_token']
const OTHER_REASONS = [
  'access_denied',
  'authError',
  'backendError',
  'dailyLimitExceeded',
  'forbidden',
  'internalError',
  'internal_failure',
  'invalid_request',
  'invalid_scope',
  'notFound',
  'org_internal',
  'redirect_uri_mismatch',
  'server_error',
  'temporarily_unavailable',
  'unsupported_grant_type',
]
const KNOWN_REASONS = [
  ...SPEED_REASONS,
  ...CLIENT_REASONS,
  ...SIGN_IN_REASONS,
  ...DISABLED_REASONS,
  ...FIRM_REASONS,
  ...WITHDRAWN_REASONS,
  ...OTHER_REASONS,
]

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
  [nameProblem(problem), ...readReasons(problem).filter((reason) => KNOWN_REASONS.includes(reason))].join(' ')

export const isGoneAtGoogle = ({ status }: GoogleProblem): boolean => status === NOT_THERE

export const isAlreadyWithdrawn = (problem: GoogleProblem): boolean => hasReason(problem, WITHDRAWN_REASONS)

export const findKindOfProblem = (problem: GoogleProblem): KindOfProblem => {
  if (mustWaitForGoogle(problem)) return 'too-fast'
  if (hasReason(problem, CLIENT_REASONS)) return 'client'
  if (hasReason(problem, DISABLED_REASONS)) return 'disabled'
  if (hasReason(problem, FIRM_REASONS)) return 'firm'
  return problem.status === NOT_SIGNED_IN || hasReason(problem, SIGN_IN_REASONS) ? 'sign-in' : 'unreachable'
}
