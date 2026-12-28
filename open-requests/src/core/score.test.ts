import { expect, test } from 'vite-plus/test'
import { practiceCases } from '../cases/practice.ts'
import { inventedPeople, makeCase, type Case, type ExpectedQuestion, type Kind } from '@open-requests/core/case'
import type { FoundQuestion, ThreadResult } from '@open-requests/core/questions'
import { reasonsGateFails, scoreCases, sharedWordRatio, type Score } from '@open-requests/core/score'

const { mia, anna } = inventedPeople
const COST = 'What is the grid connection cost?'
const VISIT = 'When is the site visit?'

type Expected = { quote: string; status?: 'open' | 'answered' }

const caseWith = (id: string, expected: Expected[], kind: Kind = 'direct'): Case =>
  makeCase(
    id,
    kind,
    'Solar A',
    [
      { day: '2026-11-02', from: anna, to: [mia], body: `${COST} ${VISIT}` },
      { day: '2026-11-03', from: anna, to: [mia], body: COST },
    ],
    expected.map((question) => ({ emailNumber: 1, ...question })),
  )

const found = (quote: string, change: Partial<FoundQuestion> = {}): FoundQuestion => ({
  emailId: 'c1-1',
  quote,
  status: 'open',
  ...change,
})

const answered = ({ thread }: Case, questions: FoundQuestion[]): ThreadResult => ({
  thread,
  answer: { outcome: 'checked', found: questions },
})

const scoreOne = (expected: Expected[], questions: FoundQuestion[]): Score => {
  const item = caseWith('c1', expected)
  return scoreCases([item], [answered(item, questions)])
}

test('similar wording is the same question, different wording is not', () => {
  expect(sharedWordRatio('send the noise study', 'Could you also send the noise study?')).toBeGreaterThanOrEqual(0.5)
  expect(sharedWordRatio(COST, VISIT)).toBeLessThan(0.5)
  expect(sharedWordRatio('', '')).toBe(0)
})

test('counts a caught question', () => {
  expect(scoreOne([{ quote: COST }], [found(COST)])).toEqual({
    open: 1,
    caught: 1,
    listed: 1,
    misses: [],
    falseAlarms: [],
    failed: [],
  })
})

test('one listed question cannot catch two questions', () => {
  const score = scoreOne([{ quote: COST }, { quote: VISIT }], [found(`${COST} ${VISIT}`)])
  expect(score.caught).toBeLessThan(2)
  expect(score.misses.length).toBeGreaterThan(0)
})

test('a question in the wrong email is a miss and a false alarm', () => {
  expect(scoreOne([{ quote: COST }], [found(COST, { emailId: 'c1-2' })])).toMatchObject({
    caught: 0,
    misses: [{ quote: COST }],
    falseAlarms: [{ quote: COST }],
  })
})

test('listing an answered question is a false alarm', () => {
  expect(scoreOne([{ quote: COST, status: 'answered' }], [found(COST)]).falseAlarms).toHaveLength(1)
})

test('calling an open question answered is a miss', () => {
  expect(scoreOne([{ quote: COST }], [found(COST, { status: 'answered' })]).misses).toHaveLength(1)
})

test('an unclear question counts as listed', () => {
  expect(scoreOne([{ quote: COST }], [found(COST, { status: 'unclear' })]).caught).toBe(1)
})

test('a case without a result is reported as failed', () => {
  expect(scoreCases([caseWith('c1', [{ quote: COST }])], []).failed).toEqual([{ caseId: 'c1', reason: 'no result' }])
})

test('open questions in a thread that failed still count as not caught', () => {
  expect(scoreCases([caseWith('c1', [{ quote: COST }, { quote: VISIT, status: 'answered' }])], [])).toMatchObject({
    open: 1,
    caught: 0,
  })
})

const scoreWith = (change: Partial<Score>): Score => ({
  open: 100,
  caught: 100,
  listed: 100,
  misses: [],
  falseAlarms: [],
  failed: [],
  ...change,
})

const missIn = (kind: Kind) => ({ caseId: 'c1', kind, quote: COST })

test('the gate passes at exactly 95% and fails just below', () => {
  expect(reasonsGateFails(scoreWith({ caught: 95 }))).toEqual([])
  expect(reasonsGateFails(scoreWith({ caught: 94 }))).toEqual(['fewer than 95% of open questions caught'])
})

test('the gate fails at exactly 20% false alarms', () => {
  const falseAlarms = (count: number) => Array.from({ length: count }, () => missIn('direct'))
  expect(reasonsGateFails(scoreWith({ falseAlarms: falseAlarms(19) }))).toEqual([])
  expect(reasonsGateFails(scoreWith({ falseAlarms: falseAlarms(20) }))).toEqual([
    '20% or more of the list is false alarms',
  ])
})

test.each(['copied', 'buried'] as const)('the gate fails on any miss in %s mail', (kind) => {
  expect(reasonsGateFails(scoreWith({ caught: 99, misses: [missIn(kind)] }))).toEqual([
    'a question was missed in copied or buried mail',
  ])
})

test('a thread that could not be checked fails the gate', () => {
  expect(reasonsGateFails(scoreWith({ failed: [{ caseId: 'c1', reason: 'refusal' }] }))).toEqual([
    '1 threads could not be checked',
  ])
})

const scorePracticeWith = (answer: (expected: ExpectedQuestion[]) => FoundQuestion[]): Score =>
  scoreCases(
    practiceCases,
    practiceCases.map((item) => answered(item, answer(item.expected))),
  )

test('perfect answers pass the gate', () => {
  expect(reasonsGateFails(scorePracticeWith((expected) => expected))).toEqual([])
})

test('a finder that finds nothing fails the gate', () => {
  expect(reasonsGateFails(scorePracticeWith(() => []))).toContain('fewer than 95% of open questions caught')
})

test('a finder that ignores every reply fails the gate', () => {
  const ignoringReplies = scorePracticeWith((expected) => expected.map((question) => ({ ...question, status: 'open' })))
  expect(reasonsGateFails(ignoringReplies)).toEqual(['20% or more of the list is false alarms'])
})
