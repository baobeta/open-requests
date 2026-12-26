import { describe, expect, test } from 'vitest'
import { isDateText, workingDaysBetween } from './dates'

describe('workingDaysBetween', () => {
  test.each([
    ['same day', '2026-10-05', '2026-10-05', 0],
    ['Monday to Wednesday', '2026-10-05', '2026-10-07', 2],
    ['Friday to Monday skips the weekend', '2026-10-09', '2026-10-12', 1],
    ['arrived on Saturday, answered on Monday', '2026-10-10', '2026-10-12', 1],
    ['answered on Saturday counts as Friday', '2026-10-08', '2026-10-10', 1],
    ['across the end of summer time', '2026-10-23', '2026-10-26', 1],
    ['across a year end', '2026-12-30', '2027-01-04', 3],
    ['reply before the request', '2026-10-07', '2026-10-05', 0],
  ])('%s', (_name, from, to, days) => {
    expect(workingDaysBetween(from, to, [])).toBe(days)
  })

  test('does not count public holidays', () => {
    expect(workingDaysBetween('2026-10-23', '2026-10-28', ['2026-10-26'])).toBe(2)
  })
})

test.each([
  ['2026-10-05', true],
  ['2026-02-30', false],
  ['05/10/2026', false],
  ['', false],
])('isDateText(%s) is %s', (text, valid) => {
  expect(isDateText(text)).toBe(valid)
})
