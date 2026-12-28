import { withoutAddresses } from './addresses.ts'
import { findFacts, type FoundFact } from './numbers.ts'
import { OTHER_TIMES, UNIT_OF_TIME, WORDS_BEFORE_UNIT } from './otherTimes.ts'
import { eachOnce } from './phrases.ts'
import { findPromisedEvents, type Place } from './promisedEvents.ts'
import { withPlainQuotationMarks } from './quotes.ts'
import { isDayWithoutMonth } from './timeWords.ts'

const DAYS_IN_LONGEST_MONTH = 31

const STARTS_WITH_UNIT = new RegExp(`^[\\s-]{0,3}${WORDS_BEFORE_UNIT}${UNIT_OF_TIME}`, 'iu')
const CLOCK = /^\d{1,2}:\d{2}$/
const PART_OF_CLOCK = /^\s?(?:uhr|h|pm|[ap]\.m\.?)(?!\p{L})/iu
const PART_OF_CLOCK_AFTER_AT = /^\s?am(?!\p{L})/iu
const WORD_AT = /(?<!\p{L})at\s+$/iu
const YEAR = /^(?:19|20)\d{2}$/
const TIME_WORD_BEFORE_YEAR =
  /(?<!\p{L})(?:in|by|until|till|since|during|before|after|early|mid|late|year|bis|ab|seit|jahr|en|avant|après|depuis|fin|année|hasta|desde|año|tegen|voor|sinds|jaar|w|do|od|roku)[\s-]{1,3}$/iu
const TIME_WORD_BEFORE_NAME =
  /(?<!\p{L})(?:in|until|till|since|during|before|after|early|mid|late|next|last|this|(?:end|start|beginning|middle)\s+of|on|im|bis|ab|vor|seit|am|anfang|mitte|ende|diesen|nächsten|letzten|(?:fin|final|finales|début|principios|mediados)\s+de|(?<!(?:\p{L}ed|drawn|written|sent|made|done|given)\s+)by)[\s-]{1,3}$/iu
const LONGEST_CONTEXT = 40

const textBefore = (text: string, position: number): string => text.slice(Math.max(0, position - LONGEST_CONTEXT), position)
const textAfter = (text: string, position: number): string => text.slice(position, position + LONGEST_CONTEXT)

const nameWithoutEnding = (name: string): string => name.replace(/(?:'s|s|')$/iu, '')

const waysToWriteName = (name: string): string[] => [
  name,
  name.toUpperCase(),
  name.slice(0, 1).toUpperCase() + name.slice(1).toLowerCase(),
]

const placesOf = (text: string, pattern: RegExp): Place[] =>
  [...text.matchAll(pattern)].map(({ 0: found, index }) => ({ start: index, end: index + found.length }))

const placeOfTimeWithNumber = (text: string, { position, length }: FoundFact, value: string): Place | null => {
  const end = position + length
  const [before, written, after] = [textBefore(text, position), text.slice(position, end), textAfter(text, end)]
  const endsWithUnit = new RegExp(`(?<!\\p{L})${UNIT_OF_TIME}$`, 'iu').test(written)
  const isDay = Number(value) <= DAYS_IN_LONGEST_MONTH && isDayWithoutMonth(before, after)
  const isYear = YEAR.test(written) && TIME_WORD_BEFORE_YEAR.test(before)
  if (endsWithUnit || isDay || isYear) return { start: position, end }
  const [unit] = STARTS_WITH_UNIT.exec(after) ??
    PART_OF_CLOCK.exec(after) ??
    (WORD_AT.test(before) ? PART_OF_CLOCK_AFTER_AT.exec(after) : null) ?? ['']
  return unit === '' ? null : { start: position, end: end + unit.length }
}

const placeOfTime = (text: string, fact: FoundFact, partsOfNames: Set<string>): Place | null => {
  const { meaning, position, length } = fact
  const place = { start: position, end: position + length }
  switch (meaning.kind) {
    case 'number':
    case 'ordinal':
      return placeOfTimeWithNumber(text, fact, meaning.value)
    case 'date':
      return place
    case 'text':
      return CLOCK.test(fact.written) ? place : null
    case 'month':
    case 'weekday':
    case 'period': {
      const isName = partsOfNames.has(nameWithoutEnding(fact.written)) && !TIME_WORD_BEFORE_NAME.test(textBefore(text, position))
      return isName ? null : place
    }
  }
}

const withoutFullNames = (text: string, names: string[]): string =>
  names
    .filter((name) => /\p{L}\s+\S/u.test(name))
    .reduce((rest, name) => rest.replaceAll(name, 'x'.repeat(name.length)), text)

const isInside = (inner: Place, outer: Place): boolean =>
  inner.start >= outer.start && inner.end <= outer.end && inner.end - inner.start < outer.end - outer.start

export const findNamedTimes = (message: string, names: string[]): string[] => {
  const plainNames = names.map(withPlainQuotationMarks)
  const text = withoutFullNames(withoutAddresses(withPlainQuotationMarks(message)), plainNames)
  const partsOfNames = new Set(plainNames.flatMap((name) => name.split(/\s+/)).map(nameWithoutEnding).flatMap(waysToWriteName))
  const places = [
    ...findFacts(text).flatMap((fact) => placeOfTime(text, fact, partsOfNames) ?? []),
    ...OTHER_TIMES.flatMap((pattern) => placesOf(text, pattern)),
    ...findPromisedEvents(text),
  ]
  const wholePlaces = places
    .filter((place) => !places.some((other) => isInside(place, other)))
    .toSorted((first, second) => first.start - second.start)
  return eachOnce(wholePlaces.map(({ start, end }) => text.slice(start, end)))
}
