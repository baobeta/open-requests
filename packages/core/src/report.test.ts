import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import { reportCase, reportList, reportScore } from './report.ts'

const { mia, tom, anna } = inventedPeople

test('reports the numbers, every mistake and the reason the gate failed', () => {
  const report = reportScore({
    open: 2,
    caught: 1,
    listed: 2,
    misses: [{ caseId: 'c1', kind: 'direct', quote: 'When?' }],
    falseAlarms: [{ caseId: 'c2', kind: 'answered', quote: 'Who?' }],
    failed: [{ caseId: 'c3', reason: 'refusal' }],
  })
  expect(report.split('\n')).toEqual([
    'Open questions caught: 1 of 2 (50%)',
    'False alarms: 1 of 2 listed (50%)',
    '  Missed c1 (direct): "When?"',
    '  False alarm c2 (answered): "Who?"',
    '  Not checked c3: refusal',
    'Gate: FAILED, because fewer than 95% of open questions caught; 20% or more of the list is false alarms; 1 threads could not be checked',
  ])
})

test('never rounds a score in its own favour', () => {
  const falseAlarms = [{ caseId: 'c1', kind: 'direct' as const, quote: 'Who?' }]
  const report = reportScore({ open: 300, caught: 299, listed: 300, misses: [], falseAlarms, failed: [] })
  expect(report).toContain('caught: 299 of 300 (99%)')
  expect(report).toContain('alarms: 1 of 300 listed (1%)')
})

test('says when the gate passed', () => {
  const report = reportScore({ open: 1, caught: 1, listed: 1, misses: [], falseAlarms: [], failed: [] })
  expect(report).toContain('Gate: PASSED')
})

test('groups the list by project and shows what needs a look', () => {
  const item = {
    id: 'x-1 when?',
    threadId: 'x',
    emailId: 'x-1',
    project: 'Solar A',
    askedBy: 'Anna Roth',
    quote: 'When?',
    daysWaiting: 4,
    needsPersonToCheck: false,
    isConfirmed: true,
  }
  const report = reportList({
    items: [item, { ...item, daysWaiting: 2, needsPersonToCheck: true }, { ...item, project: 'Wind B' }],
    notChecked: [{ id: 'y', threadId: 'y', subject: 'Lease', reason: 'refusal' }],
  })
  expect(report.split('\n')).toEqual([
    'Solar A',
    '    4 days  Anna Roth: "When?"',
    '    2 days  Anna Roth: "When?" [check this]',
    '',
    'Wind B',
    '    4 days  Anna Roth: "When?"',
    '',
    'Not checked: Lease (refusal)',
  ])
})

test('shows a case with everyone who received it', () => {
  const report = reportCase(
    makeCase('x', 'copied', 'Visit', [{ day: '2026-11-02', from: anna, to: [tom], cc: [mia], body: 'Hi.\nWhen?' }]),
  )
  expect(report).toContain('**Anna Roth** to Tom Falk, copied: Mia Berg, 2026-11-02')
  expect(report).toContain('> Hi.\n> When?')
  expect(report).toContain('- Expected: nothing to list')
})
