import { expect, test } from 'vitest'
import { chooseReply, contentTypeOf, describeStartFailure, DRAFTS_PATH, LIST_PATH, readPort } from './localServer.ts'

const files = ['/index.html', '/assets/page.js']
const ask = (change: Partial<{ method: string; host: string; url: string }> = {}) =>
  chooseReply({ method: 'GET', host: '127.0.0.1:4310', url: '/', ...change }, files)

test('serves the page, its files, the list and the drafts', () => {
  expect(ask()).toEqual({ kind: 'file', path: '/index.html' })
  expect(ask({ url: '/assets/page.js?version=1' })).toEqual({ kind: 'file', path: '/assets/page.js' })
  expect(ask({ url: LIST_PATH, host: 'localhost:4310' })).toEqual({ kind: 'list' })
  expect(ask({ url: DRAFTS_PATH })).toEqual({ kind: 'drafts' })
})

test.each(['firm.example', 'localhost.firm.example:4310', '127.0.0.1.firm.example', '', undefined])(
  'refuses a request for the host %s, even for the list and the drafts',
  (host) => {
    for (const url of [LIST_PATH, DRAFTS_PATH])
      expect(chooseReply({ method: 'GET', host, url }, files)).toMatchObject({ kind: 'refused', status: 403 })
  },
)

test.each([LIST_PATH, DRAFTS_PATH])('refuses to change anything at %s', (url) => {
  expect(ask({ method: 'POST', url })).toMatchObject({ kind: 'refused', status: 405 })
})

test.each(['/../.env', '/.env', '/assets/', '/other'])('does not serve %s', (url) => {
  expect(ask({ url })).toMatchObject({ kind: 'refused', status: 404 })
})

test.each([
  ['4310', 4310],
  ['0', null],
  ['70000', null],
  ['12.5', null],
  ['web', null],
  ['', null],
])('reads the port "%s"', (text, port) => {
  expect(readPort(text)).toBe(port)
})

test('says clearly that the port is busy and what to do', () => {
  expect(describeStartFailure('EADDRINUSE', 4310)).toBe(
    'Port 4310 is already in use. Stop the other program, or choose another port: npm start -- --port 4311',
  )
  expect(describeStartFailure('EACCES', 80)).toBe('The page could not start on port 80 (EACCES)')
})

test.each([
  ['/index.html', 'text/html; charset=utf-8'],
  ['/assets/page.js', 'text/javascript; charset=utf-8'],
  ['/assets/page.css', 'text/css; charset=utf-8'],
  ['/assets/letters.woff2', 'font/woff2'],
  ['/assets/icon.svg', 'image/svg+xml'],
  ['/assets/unknown', 'application/octet-stream'],
])('sends %s as %s', (path, type) => {
  expect(contentTypeOf(path)).toBe(type)
})
