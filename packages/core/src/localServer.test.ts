import { expect, test } from 'vite-plus/test'
import {
  chooseRefusal,
  describeFailedAnswer,
  describeStartFailure,
  readPort,
  refuseFailedAnswer,
  SECURITY_HEADERS,
  writeBrokenRequestAnswer,
} from './localServer.ts'

const askLocally = { method: 'GET', host: '127.0.0.1:4310' }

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
    'Port 4310 is already in use. Stop the other program, or choose another port: npm start -- --port 4311',
  )
  expect(describeStartFailure('EACCES', 80)).toBe('The page could not start on port 80 (EACCES)')
})
