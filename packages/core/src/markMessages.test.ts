import { expect, test } from 'vite-plus/test'
import type { SavedMark } from './markChange.ts'
import { buildMarkPath, readLoadedMarks, readMarkAnswer, readMarkWish, writeMarkWish } from './markMessages.ts'

const saved: SavedMark = {
  mark: { kind: 'waiting', on: 'Tom Falk' },
  version: 2,
  changedAt: '2026-11-12T09:00:00.000Z',
}

test('the address of a mark keeps every character of the question', () => {
  const questionId = 'a-1 50% / costs? für 20 €'
  const path = buildMarkPath(questionId)
  expect(path).toMatch(/^\/api\/marks\/[^/?#\s]+$/)
  expect(decodeURIComponent(path.slice('/api/marks/'.length))).toBe(questionId)
})

test('a question with a broken character still has an address', () => {
  expect(buildMarkPath('a-1 when\ud800?')).toBe(buildMarkPath('a-1 when\ufffd?'))
})

test('the server reads a new mark as the page sent it', () => {
  const { method, body } = writeMarkWish({ mark: { kind: 'answered' }, seenVersion: 3 })
  expect(method).toBe('PUT')
  expect(readMarkWish(method, body)).toEqual({ mark: { kind: 'answered' }, seenVersion: 3 })
})

test('putting a question back to open is sent without a mark', () => {
  const { method, body } = writeMarkWish({ mark: null, seenVersion: 1 })
  expect(method).toBe('DELETE')
  expect(readMarkWish(method, body)).toEqual({ mark: null, seenVersion: 1 })
})

test.each([
  ['PUT', ''],
  ['PUT', '{ broken'],
  ['PUT', '{"seenVersion":0}'],
  ['PUT', '{"mark":null,"seenVersion":0}'],
  ['PUT', '{"mark":{"kind":"deleted"},"seenVersion":0}'],
  ['PUT', '{"mark":{"kind":"waiting","on":" "},"seenVersion":0}'],
  ['PUT', '{"mark":{"kind":"answered"}}'],
  ['PUT', '{"mark":{"kind":"answered"},"seenVersion":-1}'],
  ['PUT', '{"mark":{"kind":"answered"},"seenVersion":0.5}'],
  ['DELETE', ''],
  ['DELETE', '{}'],
])('a change that is not complete is not read: %s %s', (method, body) => {
  expect(readMarkWish(method, body)).toBeNull()
})

test.each(['saved', 'conflict'] as const)('the page reads the answer “%s”', (outcome) => {
  expect(readMarkAnswer(JSON.stringify({ outcome, saved }))).toEqual({ outcome, saved })
})

test('the page reads why a mark was not saved', () => {
  const failed = { outcome: 'failed', reason: 'The database could not be opened (ECONNREFUSED)' }
  expect(readMarkAnswer(JSON.stringify(failed))).toEqual(failed)
})

test.each(['', 'Not found', '{}', '{"outcome":"saved"}'])('an answer that is no answer was not saved: %s', (text) => {
  const failed = { outcome: 'failed', reason: expect.stringContaining('vp run start') }
  expect(readMarkAnswer(text)).toEqual(failed)
  expect(readLoadedMarks(text)).toEqual(failed)
})

test('the page reads the saved marks with their versions', () => {
  const loaded = { outcome: 'read', marks: { a: saved, b: { ...saved, mark: null } } }
  expect(readLoadedMarks(JSON.stringify(loaded))).toEqual(loaded)
})
