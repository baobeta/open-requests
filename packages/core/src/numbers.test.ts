import { describe, expect, test } from 'vite-plus/test'
import { findUnknownFacts } from './numbers.ts'

const unknownIn = (message: string, ...sources: string[]): string[] =>
  findUnknownFacts(message, sources).map(({ written }) => written)

describe('a number that the source has', () => {
  test.each([
    ['€1,250', '1250'],
    ['1250 euros', '€1,250'],
    ['1.250 €', '1,250 euros'],
    ['1 250 €', '1250'],
    ["1'250 CHF", '1250'],
    ['1,250.50', '1.250,50'],
    ['1,250,000', '1250000'],
    ['6.8 MW', '6,8 MW'],
    ['6.80', '6.8'],
    ['0.250', '0,25'],
    ['The factor is 6.8.', 'Factor 6,8'],
    ['1.2 million euros', '1,200,000 euros'],
    ['1,2 Mio. €', '€1.2 million'],
    ['250k', '250,000'],
    ['twelve turbines', '12 turbines'],
    ['8 trucks', 'eight trucks'],
    ['two hundred metres', '200 m'],
    ['480kW', '480 kW'],
    ['the N149 turbine', 'Type n149'],
    ['500 m²', '500 m2'],
    ['at 9:00', '09:00'],
    ['1.250', 'The rate is 6.8 and the weight 1.250'],
  ])('%s is in "%s"', (message, source) => {
    expect(unknownIn(message, source)).toEqual([])
  })
})

describe('a number that the source does not have', () => {
  test.each([
    ['1,250', '1,25'],
    ['1250', '125'],
    ['25 MW', '125 MW'],
    ['250 euros', '1,250 euros'],
    ['6.8', '68'],
    ['6.8', '6 and 8'],
    ['1.2 million', '1.2 MW'],
    ['1.2', '1.2 million'],
    ['N163', 'N149 and 163 m'],
    ['within two weeks', 'soon'],
    ['at 10:30', '10.30 euros'],
    ['1250 MW', 'The rate is 6.8 and the weight 1.250'],
    ['٣ turbines', '4 turbines'],
    ['1\u200b7 turbines', '1 and 7'],
  ])('%s is not in "%s"', (message, source) => {
    expect(unknownIn(message, source)).toHaveLength(1)
  })
})

describe('a date that the source has', () => {
  test.each([
    ['18 November', '18 November 2026'],
    ['on 18.11. at the gate', '18 November'],
    ['We meet on 18.11.', '18 November'],
    ['bis 18.11.', '18. November 2026'],
    ['18.11.2026', '18 November 2026'],
    ['18.11.26', '2026-11-18'],
    ['18/11/2026', '18 November 2026'],
    ['11/18/2026', '18 November 2026'],
    ['November 18th, 2026', '18.11.2026'],
    ['the 18th', '18 November'],
    ['18 novembre', '18 November'],
    ['1er mai', '1 May'],
    ['18 de noviembre de 2026', '18.11.2026'],
    ['18 listopada', '18 November'],
    ['18.11.-20.11.', '18 November and 20 November'],
    ['26 October', 'from 26 to 29 October 2026'],
    ['26–29 October', '26 October and 29 October'],
    ['in November 2026', '18.11.2026'],
  ])('%s is in "%s"', (message, source) => {
    expect(unknownIn(message, source)).toEqual([])
  })
})

describe('a date that the source does not have', () => {
  test.each([
    ['18 November', '18 December'],
    ['18 November 2027', '18 November 2026'],
    ['18 November 2026', '18 November'],
    ['18 November', 'the 18th'],
    ['18 turbines', '18 November'],
    ['a loss of 6.8 %', 'on 6.8. we met'],
    ['The rate is 6.8.', '6 August'],
    ['02/03/2026', '2 March 2026'],
    ['18.11.', '19.11.'],
  ])('%s is not in "%s"', (message, source) => {
    expect(unknownIn(message, source)).toHaveLength(1)
  })
})

test('shows every unknown number as it is written, and each only once', () => {
  expect(unknownIn('It costs €1,300 on 19 November, so 1,300 is the price', '1,250')).toEqual(['1,300', '19 November'])
})

test('finds a number in any of the sources', () => {
  expect(unknownIn('5 or 7', 'five', '7')).toEqual([])
})

test('does not read a month that ends a sentence as a date', () => {
  expect(unknownIn('In May 2026', 'May 2026')).toEqual([])
})
