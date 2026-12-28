import { describe, expect, test } from 'vite-plus/test'
import {
  chooseTimeZone,
  countOf,
  describeSince,
  describeWhen,
  endWithFullStop,
  formatDay,
  formatFullDay,
  isYesterday,
  joinDetails,
  onOneLine,
  writeDatesInWords,
} from './wording.ts'

test.each(['It is final', 'It is final.', ' It is final. ', 'It is final\n'])(
  'a sentence ends with one full stop: "%s"',
  (text) => {
    expect(endWithFullStop(text)).toBe('It is final.')
  },
)

test.each(['Is it final?', 'Stop! '])('other signs at the end stay: "%s"', (text) => {
  expect(endWithFullStop(text)).toBe(text.trim())
})

test.each([
  [0, '0 questions'],
  [1, '1 question'],
  [2, '2 questions'],
])('%i is counted in correct English', (amount, words) => {
  expect(countOf(amount, 'question')).toBe(words)
})

test('a word with its own plural is counted with it', () => {
  expect(countOf(1, 'person is', 'people are')).toBe('1 person is')
  expect(countOf(3, 'person is', 'people are')).toBe('3 people are')
})

test('details that are not known leave no empty place', () => {
  expect(joinDetails('supplier', 'service@filter-works.example')).toBe('supplier, service@filter-works.example')
  expect(joinDetails(null, 'service@filter-works.example')).toBe('service@filter-works.example')
  expect(joinDetails(null, '')).toBe('')
})

test.each([
  ['The note of 2026-10-30 says so', 'The note of 30 October says so'],
  ['From 2026-01-05 to 2026-02-01.', 'From 5 January to 1 February.'],
  ['Part 2026-13-45 and 12026-10-30', 'Part 2026-13-45 and 12026-10-30'],
  ['2026-02-30 is no day', '2026-02-30 is no day'],
])('a date for computers is written as people say it: "%s"', (text, words) => {
  expect(writeDatesInWords(text)).toBe(words)
})

describe('days are those of the person who looks', () => {
  const EAST = 'Asia/Ho_Chi_Minh'
  const WEST = 'America/New_York'
  const LATE_IN_LONDON = '2026-12-28T18:30:00.000Z'
  const EARLY_IN_LONDON = '2026-12-29T03:30:00.000Z'

  test.each([
    [LATE_IN_LONDON, EAST, '29 December'],
    [LATE_IN_LONDON, 'UTC', '28 December'],
    [EARLY_IN_LONDON, WEST, '28 December'],
    [EARLY_IN_LONDON, EAST, '29 December'],
  ])('%s is in %s on %s', (time, timeZone, day) => {
    expect(formatDay(time, timeZone)).toBe(day)
    expect(formatFullDay(time, timeZone)).toContain(`${day} 2026`)
  })

  test.each([EAST, 'UTC', WEST])('a day without a time stays the same day in %s', (timeZone) => {
    expect(formatDay('2026-12-28', timeZone)).toBe('28 December')
  })

  test.each([
    [EAST, '2026-12-28T17:00:00.000Z', 'today', 'since today'],
    [EAST, '2026-12-28T16:59:00.000Z', 'yesterday', 'since yesterday'],
    [EAST, '2026-12-27T16:59:00.000Z', 'on 27 December', 'since 27 December'],
    [WEST, '2026-12-28T05:00:00.000Z', 'today', 'since today'],
    [WEST, '2026-12-28T04:59:00.000Z', 'yesterday', 'since yesterday'],
  ])('today and yesterday change at midnight in %s: %s was %s', (timeZone, time, when, since) => {
    const clock = { now: new Date(EARLY_IN_LONDON), timeZone }
    expect(describeWhen(time, clock)).toBe(when)
    expect(describeSince(time, clock)).toBe(since)
    expect(isYesterday(time, clock)).toBe(when === 'yesterday')
  })

  test('yesterday is right after a day with only 23 hours', () => {
    const clock = { now: new Date('2026-03-30T00:30:00+02:00'), timeZone: 'Europe/Berlin' }
    expect(describeWhen('2026-03-29T12:00:00+02:00', clock)).toBe('yesterday')
    expect(describeWhen('2026-03-28T12:00:00+01:00', clock)).toBe('on 28 March')
  })
})

test('a question over two lines is shown on one line', () => {
  expect(onOneLine(' When is\n  the visit? ')).toBe('When is the visit?')
})

test.each([
  ['Europe/Berlin', 'Europe/Berlin'],
  ['UTC', 'UTC'],
  ['Etc/Unknown', 'UTC'],
  ['', 'UTC'],
  [undefined, 'UTC'],
])('days are shown for the time zone %s of the browser in %s, and never break the page', (named, chosen) => {
  expect(chooseTimeZone(named)).toBe(chosen)
  expect(formatDay('2026-12-28T12:00:00Z', chooseTimeZone(named))).toBe('28 December')
})
