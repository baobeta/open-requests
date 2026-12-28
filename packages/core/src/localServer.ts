export const DEFAULT_PORT = 4310
export const LOCAL_ADDRESS = '127.0.0.1'
export const LIST_PATH = '/api/list'
export const DRAFTS_PATH = '/api/drafts'

export const PLAIN_TEXT = 'text/plain; charset=utf-8'
export const PAGE_NOT_BUILT = 'The page is not built yet. Start it with vp run start, which also builds it'

const READING_METHODS = ['GET', 'HEAD']
const HIGHEST_PORT = 65535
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
}

export type PageRequest = { method: string; host: string | undefined }

export type Refusal = { status: 403 | 404 | 405 | 417 | 500; text: string }

export const NOT_FOUND: Refusal = { status: 404, text: 'Not found' }

export const chooseRefusal = ({ method, host }: PageRequest): Refusal | null => {
  if (!LOCAL_HOST.test(host ?? '')) return { status: 403, text: 'This page only answers on this computer' }
  return READING_METHODS.includes(method) ? null : { status: 405, text: 'This page is read-only' }
}

export const refuseExpectation = (request: PageRequest): Refusal =>
  chooseRefusal(request) ?? { status: 417, text: 'This page cannot do what the request expects' }

const isFaultOfTheRequest = (status: number | undefined): boolean =>
  status !== undefined && status >= 400 && status < 500

export const refuseFailedAnswer = (status: number | undefined): Refusal =>
  isFaultOfTheRequest(status)
    ? NOT_FOUND
    : { status: 500, text: 'The page could not answer. The terminal shows the reason' }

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

export const describeStartFailure = (errorCode: string, port: number): string =>
  errorCode === 'EADDRINUSE'
    ? `Port ${port} is already in use. Stop the other program, or choose another port: vp run start --port ${port + 1}`
    : `The page could not start on port ${port} (${errorCode})`
