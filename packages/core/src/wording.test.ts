import { expect, test } from 'vite-plus/test'
import { countOf, endWithFullStop, joinDetails, onOneLine, writeDatesInWords } from './wording.ts'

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

test('a question over two lines is shown on one line', () => {
  expect(onOneLine(' When is\n  the visit? ')).toBe('When is the visit?')
})
