import { expect, test } from 'vite-plus/test'
import { splitAtQuote } from './highlight.ts'

const BODY = 'Hello Mia,\nwhat is the grid\nconnection cost? Anna'

test('marks the question where it stands in the email', () => {
  expect(splitAtQuote(BODY, 'What is the  grid connection COST?')).toEqual({
    before: 'Hello Mia,\n',
    question: 'what is the grid\nconnection cost?',
    after: ' Anna',
  })
})

test.each(['Is it (really) 100% + VAT?', 'a.b*c [d] $1 \\n ^x|y {2}?', 'wann dürfen wir mit dem Größennachweis rechnen?'])(
  'finds a question with special signs: %s',
  (quote) => {
    expect(splitAtQuote(`Hi. ${quote} Thanks`, quote)).toEqual({ before: 'Hi. ', question: quote, after: ' Thanks' })
  },
)

test.each(['Something nobody wrote', '', '  '])('leaves the email unmarked when "%s" is not in it', (quote) => {
  expect(splitAtQuote(BODY, quote)).toEqual({ before: BODY, question: '', after: '' })
})
