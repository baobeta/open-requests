import { expect, test } from 'vite-plus/test'
import { isQuotedIn, withoutQuotedWords } from './quotes.ts'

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

test.each([
  ['"', 'Clause 7 says: "Der Auftragnehmer haftet." Best regards'],
  ['“ ”', 'Clause 7 says: “Der Auftragnehmer haftet.” Best regards'],
  ['„ “', 'Clause 7 says: „Der Auftragnehmer haftet.“ Best regards'],
  ['« »', 'Clause 7 says: «Der Auftragnehmer haftet.» Best regards'],
  ['» «', 'Clause 7 says: »Der Auftragnehmer haftet.« Best regards'],
  ['several lines', 'Clause 7 says: "Der Auftragnehmer\nhaftet." Best regards'],
])('words between quotation marks are left out: %s', (_name, text) => {
  expect(withoutQuotedWords(text)).toMatch(/^Clause 7 says:\s+Best regards$/)
})

test.each(['The 24" pipe is ready', "It's the firm's plan, isn't it?", 'No marks at all'])(
  'nothing is left out of: %s',
  (text) => {
    expect(withoutQuotedWords(text)).toBe(text)
  },
)

test('two quotes in one text do not take the words between them away', () => {
  expect(withoutQuotedWords('First "eins" and then "zwei" too')).toMatch(/^First\s+and then\s+too$/)
})
