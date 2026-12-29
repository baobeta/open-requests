import { expect, test } from 'vite-plus/test'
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

test.each([
  [
    'a short line before a capital letter',
    'We do not know yet if\nSolar D is free of mortgages.',
    'Solar D is free of mortgages',
    'We do not know yet if\n',
  ],
  [
    'a line that ends with a date',
    'Es kommt sicher nicht am\n12. November bei Ihnen an.',
    '12. November',
    'Es kommt sicher nicht am\n',
  ],
  [
    'a heading above a normal line',
    'No longer valid:\nSubstation on plot 52.',
    'Substation on plot 52',
    'No longer valid:\n',
  ],
  [
    'a heading above a list',
    'No longer valid:\n- substation on plot 52',
    'substation on plot 52',
    'No longer valid:\n- ',
  ],
  [
    'a heading and an empty line above a list',
    'No longer valid:\n\n1. Substation on plot 52',
    'Substation on plot 52',
    'No longer valid:\n\n1. ',
  ],
  [
    'a line without a colon above a list',
    'These plans are no longer valid\n* Substation on plot 52',
    'Substation on plot 52',
    'These plans are no longer valid\n* ',
  ],
])('shows the words in front of the quote after %s', (_name, text, quote, before) => {
  expect(findPassages(text, quote)).toMatchObject([{ before }])
})

test('a later point of a list is shown with its heading and without the other points', () => {
  const text =
    'Hello Mia,\n\nNo longer valid:\n- fence on plot 9\n- substation on\n  plot 52\n- gate on plot 3\n\nBest regards'
  expect(findPassages(text, 'substation')).toEqual([
    { before: 'No longer valid:\n…\n- ', question: 'substation', after: ' on\n  plot 52' },
  ])
})

test('a list below a complete sentence is shown without that sentence', () => {
  expect(findPassages('The visit was good.\n- Substation on plot 47', 'plot 47')).toMatchObject([
    { before: '- Substation on ' },
  ])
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
  expect(findPassages('le cou\u0302t est fixe', 'coût')).toEqual([
    { before: 'le ', question: 'cou\u0302t', after: ' est fixe' },
  ])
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

const TIMES_LONGER = 10
const MOST_TIMES_MORE_WORK = 4 * TIMES_LONGER
const TRIES = 3

const measureWork = (work: () => unknown): number => {
  const measured = Array.from({ length: TRIES }, () => {
    const start = process.threadCpuUsage()
    work()
    const { user, system } = process.threadCpuUsage(start)
    return user + system
  })
  return Math.min(...measured)
}

test.each([
  ['lines', 'The fence costs 1.234 euros and\n'],
  ['points of a list', '- The fence costs 1.234 euros\n'],
])('a very long text with many %s needs only as much more work as it is longer', (_name, line) => {
  const readText = (lineCount: number) => findPassages(`Prices:\n${line.repeat(lineCount)}`, 'fence costs')
  expect(readText(500 * TIMES_LONGER).length).toBeGreaterThan(0)
  const [short, long] = [500, 500 * TIMES_LONGER].map((lineCount) => measureWork(() => readText(lineCount)))
  expect(long).toBeLessThan((short ?? 0) * MOST_TIMES_MORE_WORK)
})

test('a quote after an emoji and an accented letter is marked at the right place', () => {
  expect(findPassages('Merci 👍 André. Is the café site ready?', 'Is the café site ready?')).toEqual([
    { before: 'Merci 👍 André. ', question: 'Is the café site ready?', after: '' },
  ])
})
