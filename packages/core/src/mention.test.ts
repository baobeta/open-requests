import { expect, test } from 'vite-plus/test'
import { isMentionedIn } from './mention.ts'

const PRICE = ['163,000 euros', '163,000 euro', 'euro 163,000']

test.each([
  'It costs 163,000 euros.',
  'Es kostet 163.000 €.',
  'Es kostet 163.000,00 €.',
  'Cela coûte 163 000 euros.',
  'Cela coûte 163\u202f000\u00a0€.',
  'It costs €163,000.',
  'It costs €163k.',
  'It costs 163 k euros.',
  'It costs 163 thousand euros.',
  'Es kostet 163 Tsd. Euro.',
  'Es kostet 163000€.',
  "Es kostet 163'000 Euro.",
  'It costs **163,000** euros.',
  'It costs one hundred and sixty-three thousand euros.',
  'Es kostet hundertdreiundsechzigtausend Euro.',
  'Cela coûte cent soixante-trois mille euros.',
])('finds the same price in another spelling: %s', (text) => {
  expect(isMentionedIn(text, PRICE)).toBe(true)
})

test.each([
  'It costs 1,163,000 euros.',
  'It costs 163 euros.',
  'It costs 163,000 dollars.',
  'It costs 16.3 euros.',
  'It costs 163,500 euros.',
  'It costs one hundred and sixty-three euros.',
  'It costs two hundred and sixty-three thousand euros.',
])('does not take another amount for the price: %s', (text) => {
  expect(isMentionedIn(text, PRICE)).toBe(false)
})

test.each(['480kW', '480 kW', '480-kW', '480 KW'])('a space before the unit makes no difference: %s', (text) => {
  expect(isMentionedIn(`The peak load is ${text}.`, ['480 kW'])).toBe(true)
})

test.each(['480 MW', '480 kWp', '2.480 kW', '0,480 kW', '1480 kW', '480'])(
  'another size or unit is not the same: %s',
  (text) => {
    expect(isMentionedIn(`The peak load is ${text}.`, ['480 kW'])).toBe(false)
  },
)

test.each(['240 mm²', '240mm2', '240 mm^2'])('raised numbers are the same as normal ones: %s', (text) => {
  expect(isMentionedIn(text, ['240 mm²'])).toBe(true)
})

test.each(['le 23 février 2027', 'LE 23 FEVRIER', 'le 23 fe\u0301vrier'])('accents make no difference: %s', (text) => {
  expect(isMentionedIn(text, ['23 février'])).toBe(true)
})

test.each([
  'le vingt-trois février 2027',
  'on 23/02/2027',
  'am 23.2.2027',
  'on February 23rd',
  'on the twenty-third of February',
])('finds the same date in another form: %s', (text) => {
  expect(isMentionedIn(text, ['23 February'])).toBe(true)
})

test.each(['le vingt-quatre février 2027', 'on 23 March 2027', 'in February 2023'])(
  'does not take another date: %s',
  (text) => {
    expect(isMentionedIn(text, ['23 February'])).toBe(false)
  },
)

test('a number that follows another number keeps its own value', () => {
  expect(isMentionedIn('Option 5: 163,000 euros', PRICE)).toBe(true)
  expect(isMentionedIn('Option 5 163,000 euros', PRICE)).toBe(true)
  expect(isMentionedIn('Option 5 163,000.00 euros', PRICE)).toBe(true)
})

test('finds whole words only', () => {
  expect(isMentionedIn('We use Nordlichter.', ['Nordlicht'])).toBe(false)
  expect(isMentionedIn('Feel free to call.', ['is free'])).toBe(false)
})
