import { expect, test } from 'vitest'
import { request } from './fixtures'
import { newStudy, parseStudy, serialiseStudy } from './study'

test('a new study uses the limits from the problem analysis and no stop limit', () => {
  expect(newStudy('2026-12-26').settings).toEqual({ checkDate: '2026-12-26', firstReplyLimit: 2, minCases: 20, stopShare: null, holidays: [] })
})

test('a saved study opens unchanged', () => {
  const study = { ...newStudy('2026-12-26'), requests: [request()] }
  expect(parseStudy(serialiseStudy(study))).toEqual(study)
})

test.each([
  ['not JSON', 'hello'],
  ['another file', '{"name":"x"}'],
  ['a newer version', JSON.stringify({ ...newStudy('2026-12-26'), version: 2 })],
  ['an unknown cause', JSON.stringify({ ...newStudy('2026-12-26'), requests: [{ ...request(), fullAnswerCause: 'Z' }] })],
  ['a D cause for a first reply', JSON.stringify({ ...newStudy('2026-12-26'), requests: [{ ...request(), firstReplyCause: 'D1' }] })],
  ['an impossible date', JSON.stringify({ ...newStudy('2026-12-26'), requests: [{ ...request(), received: '2026-02-30' }] })],
  ['two requests with one id', JSON.stringify({ ...newStudy('2026-12-26'), requests: [request(), request()] })],
])('refuses %s', (_name, text) => {
  expect(() => parseStudy(text)).toThrow('This is not a mailbox check file')
})
