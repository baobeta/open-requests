import { expect, test } from 'vite-plus/test'
import {
  chooseRefusal,
  describeFailedAnswer,
  describeStartFailure,
  LIST_PATH,
  MARKS_PATH,
  readPort,
  refuseFailedAnswer,
  SECURITY_HEADERS,
  writeBrokenRequestAnswer,
} from './localServer.ts'

const askLocally = {
  method: 'GET',
  path: LIST_PATH,
  host: '127.0.0.1:4310',
  origin: undefined,
  contentType: undefined,
}
const changeMark = {
  ...askLocally,
  method: 'PUT',
  path: `${MARKS_PATH}/some-question`,
  origin: 'http://127.0.0.1:4310',
  contentType: 'application/json',
}

test.each(['127.0.0.1:4310', 'localhost:4310', 'LOCALHOST', '127.0.0.1'])('answers this computer at %s', (host) => {
  expect(chooseRefusal({ ...askLocally, host })).toBeNull()
})

test.each(['firm.example', 'localhost.firm.example:4310', '127.0.0.1.firm.example', '', undefined])(
  'refuses a request for the host %s',
  (host) => {
    expect(chooseRefusal({ ...askLocally, host })).toMatchObject({ status: 403 })
  },
)

test('only lets a browser read', () => {
  expect(chooseRefusal({ ...askLocally, method: 'HEAD' })).toBeNull()
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])
    expect(chooseRefusal({ ...askLocally, method })).toMatchObject({ status: 405 })
})

test.each(['PUT', 'DELETE'])('lets the page itself change a mark with %s', (method) => {
  expect(chooseRefusal({ ...changeMark, method })).toBeNull()
  expect(chooseRefusal({ ...changeMark, method, contentType: 'application/json; charset=utf-8' })).toBeNull()
})

test('nothing else can be changed', () => {
  expect(chooseRefusal({ ...changeMark, method: 'POST' })).toMatchObject({ status: 405 })
  for (const path of ['/', LIST_PATH, MARKS_PATH, `${MARKS_PATH}-other/some-question`])
    expect(chooseRefusal({ ...changeMark, path })).toMatchObject({ status: 405 })
})

test.each([
  'https://firm.example',
  'http://localhost:4310',
  'http://127.0.0.1:4311',
  'https://127.0.0.1:4310',
  'null',
  undefined,
])('another page cannot change a mark: %s', (origin) => {
  expect(chooseRefusal({ ...changeMark, origin })).toEqual({
    status: 403,
    text: 'Only the page itself can change a mark',
  })
})

test('a page on another address cannot change a mark by pretending to be this computer', () => {
  const pretended = { ...changeMark, host: 'firm.example', origin: 'http://firm.example' }
  expect(chooseRefusal(pretended)).toMatchObject({ status: 403 })
})

test.each([undefined, 'text/plain', 'application/x-www-form-urlencoded', 'application/jsonp'])(
  'refuses a change that is sent as %s',
  (contentType) => {
    expect(chooseRefusal({ ...changeMark, contentType })).toEqual({
      status: 415,
      text: 'A change must be sent as JSON',
    })
  },
)

test('says when a change is too large', () => {
  expect(refuseFailedAnswer(413)).toEqual({ status: 413, text: 'This change is too large' })
})

test('says nothing about the inside when an answer fails', () => {
  expect(refuseFailedAnswer(403)).toEqual({ status: 404, text: 'Not found' })
  expect(refuseFailedAnswer(undefined)).toEqual({
    status: 500,
    text: 'The page could not answer. The terminal shows the reason',
  })
})

test('tells the terminal which address failed and why', () => {
  expect(describeFailedAnswer('/api/list', 'EACCES')).toBe('/api/list could not be answered (EACCES)')
})

test('a broken request also gets the security headers', () => {
  const [head = '', text = ''] = writeBrokenRequestAnswer().split('\r\n\r\n')
  expect(head).toMatch(/^HTTP\/1\.1 400 Bad Request\r\n/)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(head).toContain(`${name}: ${value}`)
  expect(head).toContain(`Content-Length: ${text.length}`)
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
    'Port 4310 is already in use. Stop the other program, or choose another port: vp run start --port 4311',
  )
  expect(describeStartFailure('EACCES', 80)).toBe('The page could not start on port 80 (EACCES)')
})
