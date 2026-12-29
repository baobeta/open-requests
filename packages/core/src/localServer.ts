import type { ReadFailure } from './commandResult.ts'
import { PATHS_OF_HEALTH, READY_PATH } from './health.ts'

export const DEFAULT_PORT = 4310
export const LOCAL_ADDRESS = '127.0.0.1'
export const LIST_PATH = '/api/list'
export const DRAFTS_PATH = '/api/drafts'
export const MARKS_PATH = '/api/marks'
export const SESSION_PATH = '/api/session'
export const SIGN_IN_PATH = '/api/sign-in'
export const SIGN_IN_ANSWER_PATH = '/api/sign-in/answer'
export const SIGN_OUT_PATH = '/api/sign-out'
export const FETCH_PATH = '/api/fetch'
export const ACCOUNT_PATH = '/api/account'
export const SHOWN_PERSON_HEADER = 'x-shown-person'
export const LARGEST_CHANGE_IN_BYTES = 65_536

export const PLAIN_TEXT = 'text/plain; charset=utf-8'
export const PAGE_NOT_BUILT = 'The page is not built yet. Start it with vp run start, which also builds it'

const READING_METHODS = ['GET', 'HEAD']
const CHANGING_METHODS = ['PUT', 'DELETE']
const JSON_CONTENT = /^application\/json\s*(?:;|$)/i
const PATHS_OF_SIGN_IN = [SIGN_IN_PATH, SIGN_IN_ANSWER_PATH]
const PATHS_WITHOUT_SESSION = [SESSION_PATH, ...PATHS_OF_SIGN_IN]
const FILE_NAME = String.raw`[\w-][\w.-]*`
const FILE_OF_THE_PAGE = new RegExp(`^/(?!api(?:/|$))(?:${FILE_NAME}(?:/${FILE_NAME})*)?$`, 'i')
const CHANGES_WITH_SIGN_IN = [
  `PUT ${MARKS_PATH}`,
  `DELETE ${MARKS_PATH}`,
  `POST ${SIGN_OUT_PATH}`,
  `POST ${FETCH_PATH}`,
  `DELETE ${ACCOUNT_PATH}`,
]
const TOO_LARGE = 413
export const EMAILS_MISSING = 410
const HIGHEST_PORT = 65535
const SAME_ORIGIN = 'same-origin'
const PAGES_OF_SOMEBODY_ELSE = ['cross-site', 'same-site']
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i

export const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
}

const ONE_YEAR_IN_SECONDS = 31_536_000
const STAYS_WITH_HTTPS = { 'Strict-Transport-Security': `max-age=${ONE_YEAR_IN_SECONDS}` }

export const buildSecurityHeaders = (publicAddress: string | null): Record<string, string> => {
  const [scheme, host = ''] = publicAddress?.split('://') ?? []
  return scheme === 'https' && !LOCAL_HOST.test(host) ? { ...SECURITY_HEADERS, ...STAYS_WITH_HTTPS } : SECURITY_HEADERS
}

export const LIMIT_FOR_UNKNOWN_SESSIONS = 'unknown-session'

export const MOST_REQUESTS_PER_MINUTE = {
  'sign-in': 60,
  change: 300,
  health: 120,
  [LIMIT_FOR_UNKNOWN_SESSIONS]: 600,
}

export type LimitName = keyof typeof MOST_REQUESTS_PER_MINUTE

export type CountedRequest = Pick<PageRequest, 'method' | 'path'> & {
  route: string | undefined
  answersStartedSignIn: boolean
  hasSessionCookie: boolean
  wasSessionJustKnown: boolean
}

export type PageRequest = {
  method: string
  path: string
  host: string | undefined
  origin: string | undefined
  fetchSite: string | undefined
  contentType: string | undefined
}

export type SignInState = { publicAddress: string; hasSession: boolean }

export type Refusal = { status: 400 | 401 | 403 | 404 | 405 | 409 | 410 | 413 | 415 | 417 | 429 | 500; text: string }

export const NOT_FOUND: Refusal = { status: 404, text: 'Not found' }

export const NO_SESSION: Refusal = { status: 401, text: 'Sign in first' }

export const OTHER_PERSON: Refusal = { status: 409, text: 'Somebody else signed in in this browser' }

export const TOO_MANY_REQUESTS: Refusal = {
  status: 429,
  text: 'Too many requests came from this address. Wait a minute, then try again',
}

export const UNREADABLE_CHANGE: Refusal = { status: 400, text: 'This change of a mark is not complete or not known' }

export const UNKNOWN_QUESTION: Refusal = { status: 404, text: 'This question is not in the list' }

const changesMark = ({ method, path }: PageRequest): boolean => CHANGING_METHODS.includes(method) && path === MARKS_PATH

const refuseContent = ({ contentType }: PageRequest): Refusal | null =>
  JSON_CONTENT.test(contentType ?? '') ? null : { status: 415, text: 'A change must be sent as JSON' }

const refuseChange = (request: PageRequest): Refusal | null =>
  request.origin === `http://${request.host}`
    ? refuseContent(request)
    : { status: 403, text: 'Only the page itself can change a mark' }

const comesFromThePage = ({ origin, fetchSite = SAME_ORIGIN }: PageRequest, publicAddress: string): boolean =>
  origin === publicAddress && fetchSite === SAME_ORIGIN

const refuseChangeWithSignIn = (request: PageRequest, publicAddress: string): Refusal | null => {
  if (!CHANGES_WITH_SIGN_IN.includes(`${request.method} ${request.path}`))
    return { status: 405, text: 'This address does not accept this kind of request' }
  return comesFromThePage(request, publicAddress)
    ? refuseContent(request)
    : { status: 403, text: 'Only the page itself can change something' }
}

const readPath = (address: string): string => address.split('?')[0] ?? ''

export const needsSession = (address: string): boolean => {
  const path = readPath(address)
  return !PATHS_WITHOUT_SESSION.includes(path) && !FILE_OF_THE_PAGE.test(path)
}

export const chooseLimit = ({
  method,
  path,
  route,
  answersStartedSignIn,
  hasSessionCookie,
  wasSessionJustKnown,
}: CountedRequest): LimitName | null => {
  if (!READING_METHODS.includes(method)) return 'change'
  if (route === SIGN_IN_PATH || (route === SIGN_IN_ANSWER_PATH && answersStartedSignIn)) return 'sign-in'
  if (route === READY_PATH) return 'health'
  const mayBeInvented = hasSessionCookie && !wasSessionJustKnown
  const asksDatabaseForSession = route === SESSION_PATH || needsSession(path)
  return mayBeInvented && asksDatabaseForSession ? LIMIT_FOR_UNKNOWN_SESSIONS : null
}

const isOpenToOtherPages = (address: string): boolean => {
  const path = readPath(address)
  return path === SIGN_IN_ANSWER_PATH || FILE_OF_THE_PAGE.test(path)
}

const refuseReading = ({ path, fetchSite = SAME_ORIGIN }: PageRequest): Refusal | null =>
  PAGES_OF_SOMEBODY_ELSE.includes(fetchSite) && !isOpenToOtherPages(path)
    ? { status: 403, text: 'Only the page itself can ask for this' }
    : null

const chooseRefusalWithSignIn = (request: PageRequest, { publicAddress, hasSession }: SignInState): Refusal | null => {
  const [, publicHost] = publicAddress.split('://')
  if (request.host?.toLowerCase() !== publicHost)
    return { status: 403, text: 'This page only answers at its own address' }
  const refusal = READING_METHODS.includes(request.method)
    ? refuseReading(request)
    : refuseChangeWithSignIn(request, publicAddress)
  if (refusal) return refusal
  return hasSession || !needsSession(request.path) ? null : NO_SESSION
}

const asksForHealth = ({ method, path }: PageRequest): boolean =>
  READING_METHODS.includes(method) && PATHS_OF_HEALTH.includes(readPath(path))

export const chooseRefusal = (request: PageRequest, signIn: SignInState | null = null): Refusal | null => {
  if (asksForHealth(request)) return null
  if (signIn !== null) return chooseRefusalWithSignIn(request, signIn)
  if (!LOCAL_HOST.test(request.host ?? '')) return { status: 403, text: 'This page only answers on this computer' }
  if (READING_METHODS.includes(request.method)) return null
  return changesMark(request) ? refuseChange(request) : { status: 405, text: 'This page is read-only' }
}

export const refuseOtherPerson = (
  method: string,
  shownPersonId: string | undefined,
  signedInPersonId: string,
): Refusal | null => {
  const isUnnamedReading = READING_METHODS.includes(method) && shownPersonId === undefined
  return isUnnamedReading || shownPersonId === signedInPersonId ? null : OTHER_PERSON
}

export const refuseExpectation = (request: PageRequest, publicAddress: string | null = null): Refusal =>
  chooseRefusal(request, publicAddress === null ? null : { publicAddress, hasSession: true }) ?? {
    status: 417,
    text: 'This page cannot do what the request expects',
  }

export const isFaultOfTheRequest = (status: number | null | undefined): boolean =>
  typeof status === 'number' && status >= 400 && status < 500

export const refuseFailedAnswer = (status: number | undefined): Refusal => {
  if (status === TOO_LARGE) return { status: TOO_LARGE, text: 'This change is too large' }
  return isFaultOfTheRequest(status)
    ? NOT_FOUND
    : { status: 500, text: 'This tool could not answer. Try again, or tell the person who runs it' }
}

export const refuseFailure = ({ reason, mustFetchAgain }: ReadFailure): Refusal =>
  mustFetchAgain ? { status: EMAILS_MISSING, text: reason } : refuseFailedAnswer(undefined)

export const BROKEN_REQUEST_REFUSED = 'A request that could not be read was refused'

export const describeFailedAnswer = (path: string, errorCode: string): string =>
  `${path} could not be answered (${errorCode})`

export const writeBrokenRequestAnswer = (): string => {
  const text = 'This request is broken'
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Type': PLAIN_TEXT,
    'Content-Length': text.length,
    Connection: 'close',
  }
  const headerLines = Object.entries(headers).map(([name, value]) => `${name}: ${value}`)
  return ['HTTP/1.1 400 Bad Request', ...headerLines, '', text].join('\r\n')
}

export const readPort = (text: string): number | null => {
  const port = Number(text)
  return Number.isInteger(port) && port > 0 && port <= HIGHEST_PORT ? port : null
}

export const describeStartFailure = (errorCode: string, port: number, canChoosePort = true): string => {
  if (errorCode !== 'EADDRINUSE') return `The page could not start on port ${port} (${errorCode})`
  return canChoosePort
    ? `Port ${port} is already in use. Stop the other program, or choose another port: vp run start --port ${port + 1}`
    : `Port ${port} is already in use, and this command has no other port. Stop the other program, then try again`
}
