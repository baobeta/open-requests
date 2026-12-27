import { expect, test } from 'vitest'
import { findPassages } from './passage.ts'

const LAND = [
  'Land lease: signed.',
  'Mortgages: we do not know if the land is free of mortgages. The notary has the extract.',
  'Main gate: on the south side.',
].join('\n')

test('a cut quote is shown with everything that its line says', () => {
  expect(findPassages(LAND, 'the land is free of mortgages')).toEqual([
    {
      before: 'Mortgages: we do not know if ',
      question: 'the land is free of mortgages',
      after: '. The notary has the extract.',
    },
  ])
})

test('a sentence that goes over several lines is shown completely', () => {
  const email = 'Hello Mia,\n\nas far as I can see we do not know if\nthe land is free of\nmortgages.\nAnna'
  expect(findPassages(email, 'the land is free')).toEqual([
    { before: 'as far as I can see we do not know if\n', question: 'the land is free', after: ' of\nmortgages.' },
  ])
})

test('a long line that breaks before a capital letter still belongs to the next one', () => {
  const email = 'We looked at the papers of the land again, and we do not know if\nMs Holm owns it.\nBest regards'
  expect(findPassages(email, 'Ms Holm owns it')[0]?.before).toContain('we do not know if')
  expect(findPassages(email, 'Ms Holm owns it')[0]?.after).toBe('.')
})

test('a quote over two lines shows both', () => {
  expect(findPassages(LAND, 'signed. Mortgages: we')).toMatchObject([
    { before: 'Land lease: ', question: 'signed.\nMortgages: we', after: expect.stringContaining('do not know') },
  ])
})

test('words that stand in several lines are shown in each of them', () => {
  const text = 'Plot 52 was the first idea.\nPlot 52 and plot 52 are too wet.\nFence.'
  expect(findPassages(text, 'plot 52')).toEqual([
    { before: '', question: 'Plot 52', after: ' was the first idea.' },
    { before: '', question: 'Plot 52', after: ' and plot 52 are too wet.' },
  ])
})

test('finds the quote although it has other quotation marks, spaces, capitals or hidden characters', () => {
  const text = 'He said: “the\u00a0road isn’t\u200b ready” in m³…'
  expect(findPassages(text, '"The road  isn\'t ready" in m3...')).toEqual([
    { before: 'He said: ', question: '“the\u00a0road isn’t\u200b ready” in m³…', after: '' },
  ])
  expect(findPassages('le cou\u0302t est fixe', 'coût')).toEqual([{ before: 'le ', question: 'cou\u0302t', after: ' est fixe' }])
})

test('marks the whole number and not a part of another one', () => {
  expect(findPassages('Height 9.5 metres, width 5 metres.', '5 metres')).toMatchObject([
    { before: 'Height 9.5 metres, width ' },
  ])
})

test('works for a language without spaces', () => {
  expect(findPassages('接続費用は1250円です', '費用は1250円')).toEqual([
    { before: '接続', question: '費用は1250円', after: 'です' },
  ])
})

test.each(['Something nobody wrote', '', ' ', '[a-z]+'])('finds nothing for "%s"', (quote) => {
  expect(findPassages(LAND, quote)).toEqual([])
})

test('reads a very long text without delay', () => {
  const start = performance.now()
  expect(findPassages('The fence costs 1.234 euros and\n'.repeat(5_000), 'fence costs').length).toBeGreaterThan(0)
  expect(performance.now() - start).toBeLessThan(1000)
})
