import { describe, expect, test } from 'vitest'
import { KINDS } from '../core/case.ts'
import { isOutside } from '../core/mail.ts'
import { buildList, UNSORTED } from '../core/list.ts'
import { checkQuestions } from '../core/questions.ts'
import { demoProjects, demoToday } from './demo.ts'
import { practiceCases } from './practice.ts'

const sets = [{ name: 'practice', cases: practiceCases }]

describe.each(sets)('$name set', ({ cases }) => {
  test('every case has its own id', () => {
    expect(new Set(cases.map(({ id }) => id)).size).toBe(cases.length)
  })

  test('every kind of email is covered', () => {
    expect(new Set(cases.map(({ kind }) => kind))).toEqual(new Set(Object.keys(KINDS)))
  })

  test.each(cases)('$id: every expected quote is really in an email from outside', ({ thread, expected }) => {
    expect(checkQuestions(thread, expected).filter(({ needsPersonToCheck }) => needsPersonToCheck)).toEqual([])
  })

  test.each(cases)('$id: emails are in date order', ({ thread }) => {
    const dates = thread.emails.map(({ sentAt }) => sentAt)
    expect(dates).toEqual([...dates].sort())
  })

  test.each(cases)('$id: the kind fits the expected answers', ({ kind, thread, expected }) => {
    const open = expected.filter(({ status }) => status === 'open').length
    if (kind === 'answered' || kind === 'no-question') expect(open).toBe(0)
    else expect(open).toBeGreaterThan(0)
    if (kind === 'two-questions') expect(open).toBe(2)
    if (kind === 'answered' || kind === 'partly-answered') expect(expected.length).toBeGreaterThan(open)
    if (kind === 'copied')
      expect(thread.emails.some(({ from, cc }) => isOutside(from) && cc.some((person) => !isOutside(person)))).toBe(true)
    if (kind === 'buried')
      expect(thread.emails.length >= 4 || thread.emails.some(({ body }) => body.length >= 300)).toBe(true)
  })

  test.each(cases)('$id: an answer comes from the firm, after the question', ({ kind, thread, expected }) => {
    for (const { emailId, status } of expected) {
      if (status === 'open' && kind !== 'holding-reply') continue
      const asked = thread.emails.findIndex(({ id }) => id === emailId)
      expect(thread.emails.slice(asked + 1).some(({ from }) => !isOutside(from))).toBe(true)
    }
  })

  test('has enough answered questions to fail a finder that ignores replies', () => {
    const all = cases.flatMap(({ expected }) => expected)
    const answered = all.filter(({ status }) => status === 'answered').length
    expect(answered * 2).toBeGreaterThanOrEqual(all.length - answered)
  })
})

describe('demo list from the practice set', () => {
  const { items } = buildList(
    practiceCases.map(({ thread, expected }) => ({ thread, answer: { outcome: 'checked', found: expected } })),
    demoProjects,
    demoToday,
  )

  test('every project, and mail without a known project, has a waiting question', () => {
    expect(new Set(items.map(({ project }) => project))).toEqual(
      new Set([...demoProjects.map(({ name }) => name), UNSORTED]),
    )
  })

  test('nobody has asked in the future', () => {
    expect(items.filter(({ daysWaiting }) => daysWaiting < 0)).toEqual([])
  })
})
