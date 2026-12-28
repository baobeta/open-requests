import { describe, expect, test } from 'vite-plus/test'
import { TOO_MANY_REQUESTS } from './localServer.ts'
import type { SavedMark } from './markChange.ts'
import { readLoadedMarks, readMarkAnswer, readMarkWish, writeMarkWish } from './markMessages.ts'

const saved: SavedMark = {
  mark: { kind: 'waiting', on: 'Tom Falk' },
  version: 2,
  changedAt: '2026-11-12T09:00:00.000Z',
}

const questionId = 'a-1 "50%" / costs? für 20 €\n'

test('the server reads a new mark as the page sent it, with every character of the question', () => {
  const wish = { questionId, mark: { kind: 'answered' as const }, seenVersion: 3 }
  const { method, body } = writeMarkWish(wish)
  expect(method).toBe('PUT')
  expect(readMarkWish(method, body)).toEqual(wish)
})

test('a question with a broken character is sent in the form that the database keeps', () => {
  const { method, body } = writeMarkWish({ questionId: 'a-1 when\ud800?', mark: null, seenVersion: 1 })
  expect(readMarkWish(method, body)).toMatchObject({ questionId: 'a-1 when\ufffd?' })
})

test('putting a question back to open is sent without a mark', () => {
  const { method, body } = writeMarkWish({ questionId, mark: null, seenVersion: 1 })
  expect(method).toBe('DELETE')
  expect(readMarkWish(method, body)).toEqual({ questionId, mark: null, seenVersion: 1 })
})

test.each([
  ['PUT', ''],
  ['PUT', '{ broken'],
  ['PUT', '{"questionId":"a","seenVersion":0}'],
  ['PUT', '{"questionId":"a","mark":null,"seenVersion":0}'],
  ['PUT', '{"questionId":"a","mark":{"kind":"deleted"},"seenVersion":0}'],
  ['PUT', '{"questionId":"a","mark":{"kind":"waiting","on":" "},"seenVersion":0}'],
  ['PUT', '{"questionId":"a","mark":{"kind":"answered"}}'],
  ['PUT', '{"questionId":"a","mark":{"kind":"answered"},"seenVersion":-1}'],
  ['PUT', '{"questionId":"a","mark":{"kind":"answered"},"seenVersion":0.5}'],
  ['PUT', '{"mark":{"kind":"answered"},"seenVersion":0}'],
  ['DELETE', ''],
  ['DELETE', '{"questionId":"a"}'],
  ['DELETE', '{"seenVersion":0}'],
])('a change that is not complete is not read: %s %s', (method, body) => {
  expect(readMarkWish(method, body)).toBeNull()
})

const answerOf = (content: unknown, status = 200) => ({ status, text: JSON.stringify(content) })

test.each(['saved', 'conflict'] as const)('the page reads the answer “%s”', (outcome) => {
  expect(readMarkAnswer(answerOf({ outcome, saved }), false)).toEqual({ outcome, saved })
})

test('the page reads why a mark was not saved', () => {
  const failed = { outcome: 'failed', reason: 'The database could not be opened (ECONNREFUSED)' }
  expect(readMarkAnswer(answerOf(failed), false)).toEqual(failed)
})

test.each([
  { status: null, text: null },
  { status: 200, text: '' },
  { status: 200, text: '{}' },
  { status: 200, text: '{"outcome":"saved"}' },
  { status: 502, text: null },
])('the page says to look at the server when nothing useful came back: %o', (answer) => {
  const failed = { outcome: 'failed', reason: expect.stringContaining('The server did not answer') }
  expect(readMarkAnswer(answer, false)).toEqual(failed)
  expect(readLoadedMarks(answer, false)).toEqual(failed)
})

test.each([
  [400, 'do not fit together'],
  [403, 'opened with another address'],
  [404, 'is not in the list of the server any more'],
  [405, 'do not fit together'],
  [413, 'too long'],
  [415, 'do not fit together'],
])('a change that the server refuses with %i has its own reason', (status, words) => {
  const refused = readMarkAnswer({ status, text: null }, false)
  expect(refused).toEqual({ outcome: 'refused', reason: expect.stringContaining(words) })
})

test.each([true, false])('a change that came too fast is not lost, but tried again later', (isSignedIn) => {
  const answer = readMarkAnswer({ status: TOO_MANY_REQUESTS.status, text: TOO_MANY_REQUESTS.text }, isSignedIn)
  expect(answer).toEqual({ outcome: 'failed', reason: expect.stringContaining('Too many') })
})

test('a server that failed may have saved the change, so this is not a refusal', () => {
  expect(readMarkAnswer({ status: 500, text: null }, false)).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('The terminal shows the reason'),
  })
})

test('a server that knows no marks yet does not fit to the page', () => {
  expect(readLoadedMarks({ status: 404, text: null }, false)).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('do not fit together'),
  })
})

test('the page reads the saved marks with their versions', () => {
  const loaded = { outcome: 'read', marks: { a: saved, b: { ...saved, mark: null } } }
  expect(readLoadedMarks(answerOf(loaded), false)).toEqual(loaded)
})

describe('a person who signed in', () => {
  const STATUSES = [null, 400, 403, 404, 405, 413, 415, 500, 502]

  test.each(STATUSES)('reads nothing about a command or the terminal, also after %s', (status) => {
    const answer = { status, text: null }
    for (const read of [readMarkAnswer(answer, true), readLoadedMarks(answer, true)]) {
      expect(read).toMatchObject({ reason: expect.any(String) })
      expect(JSON.stringify(read)).not.toMatch(/vp run|terminal/)
    }
  })

  test.each([null, 500, 502])('is asked to tell the person who runs the tool when %s stays', (status) => {
    expect(readMarkAnswer({ status, text: null }, true)).toMatchObject({
      reason: expect.stringContaining('tell the person who runs this tool'),
    })
  })
})
