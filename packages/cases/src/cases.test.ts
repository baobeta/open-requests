import { describe, expect, test } from 'vite-plus/test'
import { KINDS, type Case, type Kind } from '@open-requests/core/case'
import { isOutside } from '@open-requests/core/mail'
import { buildList, UNSORTED } from '@open-requests/core/list'
import { checkQuestions } from '@open-requests/core/questions'
import { containsWords, wordsIn } from '@open-requests/core/words'
import { blindCases } from './blind.ts'
import { demoProjects, demoToday } from './demo.ts'
import { earlierHiddenCases } from './earlierHidden.ts'
import { practiceCases } from './practice.ts'
import { repeatedMailCases } from './repeatedMail.ts'

const MINIMUM_OPEN_QUESTIONS = 60
const MINIMUM_THREADS_WITH_NOTHING_OPEN = 15
const MINIMUM_THREADS_OF_EACH_KIND = 5

const sets = [
  { name: 'practice', cases: practiceCases },
  { name: 'earlier hidden', cases: earlierHiddenCases },
  { name: 'blind', cases: blindCases },
]

const setsWithRepeatedMail = [...sets, { name: 'repeated mail', cases: repeatedMailCases }]

const countOpen = ({ expected }: Pick<Case, 'expected'>): number =>
  expected.filter(({ status }) => status === 'open').length

const FEWEST_WORDS_IN_A_REPEATED_LINE = 4

const sharesALine = (older: string, newer: string): boolean =>
  older
    .split(/[\n.?!]/)
    .some((line) => wordsIn(line).length >= FEWEST_WORDS_IN_A_REPEATED_LINE && containsWords(newer, line))

const ignoringSpacesAndCapitals = (text: string): string => text.replace(/\s+/g, ' ').trim().toLowerCase()

test.each(sets)('$name set: every kind of email is covered', ({ cases }) => {
  expect(new Set(cases.map(({ kind }) => kind))).toEqual(new Set(Object.keys(KINDS)))
})

test.each(repeatedMailCases)('$id: a later email repeats older mail', ({ thread: { emails } }) => {
  const isRepeated = emails.some(({ body }, index) =>
    emails.slice(0, index).some((older) => sharesALine(older.body, body)),
  )
  expect(isRepeated).toBe(true)
})

describe.each(setsWithRepeatedMail)('$name set', ({ cases }) => {
  test('every case has its own id', () => {
    expect(new Set(cases.map(({ id }) => id)).size).toBe(cases.length)
  })

  test.each(cases)('$id: every expected quote is really in an email from outside', ({ thread, expected }) => {
    expect(checkQuestions(thread, expected).filter(({ needsPersonToCheck }) => needsPersonToCheck)).toEqual([])
  })

  test.each(cases)('$id: emails are in date order', ({ thread }) => {
    const dates = thread.emails.map(({ sentAt }) => sentAt)
    expect(dates).toEqual([...dates].sort())
  })

  test.each(cases)('$id: the kind fits the expected answers', ({ kind, thread, expected }) => {
    const open = countOpen({ expected })
    if (kind === 'answered' || kind === 'no-question') expect(open).toBe(0)
    else expect(open).toBeGreaterThan(0)
    if (kind === 'two-questions') expect(open).toBe(2)
    if (kind === 'answered' || kind === 'partly-answered') expect(expected.length).toBeGreaterThan(open)
    if (kind === 'copied')
      expect(thread.emails.some(({ from, cc }) => isOutside(from) && cc.some((person) => !isOutside(person)))).toBe(
        true,
      )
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

describe('blind set', () => {
  test('has enough open questions for a final score', () => {
    const open = blindCases.reduce((total, blindCase) => total + countOpen(blindCase), 0)
    expect(open).toBeGreaterThanOrEqual(MINIMUM_OPEN_QUESTIONS)
  })

  test('has enough threads with nothing open to show false alarms', () => {
    const threadsWithNothingOpen = blindCases.filter((blindCase) => countOpen(blindCase) === 0)
    expect(threadsWithNothingOpen.length).toBeGreaterThanOrEqual(MINIMUM_THREADS_WITH_NOTHING_OPEN)
  })

  test.each(Object.keys(KINDS) as Kind[])('has enough threads of the kind %s', (kind) => {
    const threads = blindCases.filter((blindCase) => blindCase.kind === kind)
    expect(threads.length).toBeGreaterThanOrEqual(MINIMUM_THREADS_OF_EACH_KIND)
  })

  test('no question also appears in an earlier set', () => {
    const earlierTexts = [...practiceCases, ...earlierHiddenCases]
      .flatMap(({ thread }) => thread.emails)
      .map(({ subject, body }) => ignoringSpacesAndCapitals(`${subject}\n${body}`))
    const idsOfCopies = blindCases
      .filter(({ expected }) =>
        expected.some(({ quote }) => earlierTexts.some((text) => text.includes(ignoringSpacesAndCapitals(quote)))),
      )
      .map(({ id }) => id)
    expect(idsOfCopies).toEqual([])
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
