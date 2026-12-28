import { expect, test } from 'vite-plus/test'
import { chooseLogEntry, LEFT_OUT_ENTRY } from './logEntry.ts'

const REQUEST = {
  event: 'request',
  method: 'GET',
  route: '/api/list',
  status: 200,
  durationInMilliseconds: 12,
} as const

test.each([
  ['a request', REQUEST],
  ['a request without an answer', { ...REQUEST, status: null }],
  ['a report', { event: 'report', text: 'The emails could not be checked' }],
])('the log keeps %s as it is', (_name, entry) => {
  expect(chooseLogEntry(entry, false)).toEqual(entry)
})

test('the log keeps nothing else that comes with a request', () => {
  const headers = { cookie: 'some-secret' }
  expect(chooseLogEntry({ ...REQUEST, url: '/api/list?name=some-secret', headers }, false)).toEqual(REQUEST)
})

test.each([
  ['a text of a library', 'Failed query: some-secret'],
  ['an error of a library', { err: new Error('some-secret') }],
  ['an unknown event', { event: 'some-secret' }],
  ['a request with a wrong part', { ...REQUEST, status: 'some-secret' }],
  ['nothing', undefined],
])('%s is only counted when it is a problem, and otherwise left out', (_name, entry) => {
  expect(chooseLogEntry(entry, true)).toEqual(LEFT_OUT_ENTRY)
  expect(chooseLogEntry(entry, false)).toBeNull()
})
