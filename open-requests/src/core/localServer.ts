export const DEFAULT_PORT = 4310
export const LOCAL_ADDRESS = '127.0.0.1'
export const LIST_PATH = '/api/list'
export const DRAFTS_PATH = '/api/drafts'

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

const CONTENT_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
}

export const contentTypeOf = (path: string): string =>
  CONTENT_TYPES[path.split('.').at(-1) ?? ''] ?? 'application/octet-stream'

export type PageRequest = { method: string | undefined; host: string | undefined; url: string | undefined }

export type Reply =
  | { kind: 'file'; path: string }
  | { kind: 'list' }
  | { kind: 'drafts' }
  | { kind: 'refused'; status: 403 | 404 | 405; text: string }

export const chooseReply = ({ method, host, url }: PageRequest, filePaths: string[]): Reply => {
  if (!LOCAL_HOST.test(host ?? ''))
    return { kind: 'refused', status: 403, text: 'This page only answers on this computer' }
  if (method !== 'GET' && method !== 'HEAD') return { kind: 'refused', status: 405, text: 'This page is read-only' }
  const [path = ''] = (url ?? '').split('?')
  if (path === LIST_PATH) return { kind: 'list' }
  if (path === DRAFTS_PATH) return { kind: 'drafts' }
  const filePath = path === '/' ? '/index.html' : path
  return filePaths.includes(filePath)
    ? { kind: 'file', path: filePath }
    : { kind: 'refused', status: 404, text: 'Not found' }
}

export const readPort = (text: string): number | null => {
  const port = Number(text)
  return Number.isInteger(port) && port > 0 && port <= HIGHEST_PORT ? port : null
}

export const describeStartFailure = (errorCode: string, port: number): string =>
  errorCode === 'EADDRINUSE'
    ? `Port ${port} is already in use. Stop the other program, or choose another port: npm start -- --port ${port + 1}`
    : `The page could not start on port ${port} (${errorCode})`
