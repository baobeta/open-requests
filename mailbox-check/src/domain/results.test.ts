import { describe, expect, test } from 'vitest'
import { onTimeRequest, settings } from './fixtures'
import { wilsonLowerBound, resultsAsShareableCounts, summarise } from './results'
import { newStudy } from './study'
import type { Cause, ClientRequest, Settings, Study } from './types'

const late = (cause: Cause, over: Partial<ClientRequest> = {}) =>
  onTimeRequest({ fullAnswer: '2026-11-18', fullAnswerCause: cause, proof: 'x', inputAsked: '2026-10-06', consequence: 'Extra cost', ...over })
const times = (n: number, r: ClientRequest) => Array.from({ length: n }, (_, i) => ({ ...r, id: `${r.id}-${i}-${r.fullAnswerCause}` }))
const study = (requests: ClientRequest[], over: Partial<Settings> = {}): Study => ({
  ...newStudy('2026-12-26'),
  settings: settings(over),
  requests,
})
const harmfulFull = (requests: ClientRequest[]) => summarise(study(requests)).measures[0]!

describe('decision rule from the problem analysis', () => {
  test.each([
    [15, 20, true],
    [14, 20, false],
    [38, 60, true],
    [37, 60, false],
  ])('%i of %i passes: %s', (hits, total, passes) => {
    expect(wilsonLowerBound(hits, total) > 0.5).toBe(passes)
  })

  test('names the main cause at 15 of 20', () => {
    expect(harmfulFull([...times(15, late('E')), ...times(5, late('F'))]).verdict).toEqual({ kind: 'main', group: 'E' })
  })
  test('names none at 14 of 20', () => {
    expect(harmfulFull([...times(14, late('E')), ...times(6, late('F'))]).verdict).toEqual({ kind: 'unclear' })
  })
  test('needs 20 cases even when all agree', () => {
    expect(harmfulFull(times(19, late('E'))).verdict).toEqual({ kind: 'too-few', cases: 19, needed: 20 })
  })
  test('counts A and B together, because they lead to the same decision', () => {
    expect(harmfulFull([...times(8, late('A')), ...times(7, late('B')), ...times(5, late('C'))]).verdict).toEqual({ kind: 'main', group: 'AB' })
  })
  test('waits until every request is finished', () => {
    const open = onTimeRequest({ id: 'open', firstReply: '2026-10-20' })
    expect(harmfulFull([...times(20, late('E')), open]).verdict).toEqual({ kind: 'unfinished', count: 1 })
  })
})

test('harmful cases are counted apart from all late cases', () => {
  const m = summarise(study([late('E'), late('F', { id: 'b', consequence: 'Nothing' }), late('C', { id: 'c', consequence: 'Not known' })])).measures
  expect(m.map((x) => x.cases)).toEqual([1, 0, 3, 0])
})

test('ignores a cause left behind after the dates were corrected', () => {
  expect(summarise(study([onTimeRequest({ fullAnswerCause: 'E', firstReplyCause: 'A' })])).measures.every((m) => m.cases === 0)).toBe(true)
})

test('a request late in both ways counts once as harmful', () => {
  const both = late('E', { firstReply: '2026-10-20', firstReplyCause: 'A' })
  expect(summarise(study([both, onTimeRequest({ id: 'ok' })])).overview).toMatchObject({
    total: 2, unfinished: 0, lateFirst: 1, judgedFirst: 2, lateFull: 1, judgedFull: 2, lateHarmful: 1,
  })
})

test('late requests with an unknown consequence are shown, not hidden among the harmless', () => {
  expect(summarise(study([late('E', { consequence: 'Not known' })])).overview).toMatchObject({ lateHarmful: 0, lateWithUnknownHarm: 1 })
})

test('counts incomplete files on their own', () => {
  const r = onTimeRequest({ incompleteFile: 'Yes', consequence: 'Missed deadline' })
  expect(summarise(study([r])).overview).toMatchObject({ incompleteFiles: 1, incompleteHarmful: 1, lateHarmful: 0 })
})

describe('stop rule', () => {
  const twenty = [late('E'), ...times(19, onTimeRequest())]
  test.each<[string, ClientRequest[], number | null, string]>([
    ['no limit agreed', twenty, null, 'no-limit'],
    ['too few requests', twenty.slice(0, 19), 0.1, 'too-few'],
    ['below the limit', twenty, 0.1, 'stop'],
    ['at the limit', twenty, 0.05, 'continue'],
  ])('%s', (_name, requests, stopShare, expected) => {
    expect(summarise(study(requests, { stopShare })).worthIt).toBe(expected)
  })
})

test('the text to share holds no request details', () => {
  const secret = late('D1', { title: 'SECRET-TITLE', proof: 'SECRET-PROOF', missingInput: 'SECRET-INPUT', inputOwner: 'SECRET-OWNER', project: 'SECRET-PROJECT' })
  const text = resultsAsShareableCounts(summarise(study([secret])))
  expect(text).toContain('Late full answers: 1 of 1')
  expect(text).not.toContain('SECRET')
})
