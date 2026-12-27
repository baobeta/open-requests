import { expect, test } from 'vitest'
import { isQuotedIn } from './quotes.ts'

const text = 'Cost of the grid  connection:\n163,000 euros. Losses are 6.8 % for Anna’s roof.'

test.each([
  ['exact words', 'Cost of the grid'],
  ['other spacing', ' cost of the grid connection: 163,000   euros '],
  ['another kind of apostrophe', "for Anna's roof"],
])('finds a quote with %s', (_name, quote) => {
  expect(isQuotedIn(text, quote)).toBe(true)
})

test.each([
  ['nothing', ''],
  ['only spaces', '  \n'],
  ['only punctuation', '.'],
  ['words that are not there', 'Cost of the fence'],
  ['a part of a word', 'ost of the grid'],
  ['the end of a longer number', '000 euros'],
  ['the start of a longer number', 'Losses are 6'],
  ['the start of a decimal number', 'Losses are 6.'],
  ['words with a gap', 'Cost of the connection'],
])('does not find a quote with %s', (_name, quote) => {
  expect(isQuotedIn(text, quote)).toBe(false)
})

test.each([
  ['many places that cut a number', `${'1'.repeat(100_000)} 1`, '1'],
  ['many numbers', '1.234 '.repeat(17_000), '1.234 1.234'],
])('finds a quote in a very long text with %s without delay', (_name, longText, quote) => {
  const start = performance.now()
  expect(isQuotedIn(longText, quote)).toBe(true)
  expect(performance.now() - start).toBeLessThan(1000)
})

test('works for a language without spaces', () => {
  expect(isQuotedIn('接続費用は1250円です', '費用は1250円')).toBe(true)
})
