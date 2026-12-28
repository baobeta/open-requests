import { expect, test } from 'vite-plus/test'
import { countOf, endWithFullStop, formatDayWithWeekday, joinDetails, onOneLine } from './wording.ts'

test.each(['It is final', 'It is final.', ' It is final. ', 'It is final\n'])('a sentence ends with one full stop: "%s"', (text) => {
  expect(endWithFullStop(text)).toBe('It is final.')
})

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

test('a day in this list has its weekday but no year', () => {
  expect(formatDayWithWeekday('2026-12-10T09:00:00Z')).toBe('Thursday 10 December')
})

test('a question over two lines is shown on one line', () => {
  expect(onOneLine(' When is\n  the visit? ')).toBe('When is the visit?')
})
