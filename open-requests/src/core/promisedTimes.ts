import { withoutAddresses } from './addresses.ts'
import { EVENTS, NEGATION, WORDS_THAT_START_A_NEW_PART } from './eventWords.ts'
import { guessLanguage, LANGUAGES, type Language } from './languages.ts'
import { findFacts, type FoundFact } from './numbers.ts'
import { UNITS_OF_TIME } from './numberWords.ts'
import { eachOnce, wholeWords, wordList, wordsBetween, WORDS_THAT_END_A_PHRASE } from './phrases.ts'
import { withPlainQuotationMarks } from './quotes.ts'
import { isDayWithoutMonth } from './timeWords.ts'

type Place = { start: number; end: number }

const MOST_WORDS_BEFORE_EVENT = 5
const DAYS_IN_LONGEST_MONTH = 31

const wordsBeforeEvent = wordsBetween(MOST_WORDS_BEFORE_EVENT, WORDS_THAT_END_A_PHRASE)

const EVENT_PATTERNS = LANGUAGES.flatMap((language) => {
  const { before, until, meetings, otherEvents, wholePhrases } = EVENTS[language]
  return [
    wholeWords(`(?:${before})\\s+${wordsBeforeEvent}(?:${meetings}|${otherEvents})`),
    wholeWords(`(?:${until})\\s+${wordsBeforeEvent}(?:${meetings})`),
    wholeWords(wholePhrases),
  ]
})

const UNIT_OF_TIME = `(?:${UNITS_OF_TIME.toSorted((first, second) => second.length - first.length).join('|')})(?!\\p{L})`
const WORDS_BEFORE_UNIT = '(?:(?:working|business|calendar|more|full|weitere[nr]?|autres|andere)\\s+)?'
const STARTS_WITH_UNIT = new RegExp(`^[\\s-]{0,3}${WORDS_BEFORE_UNIT}${UNIT_OF_TIME}`, 'iu')
const UNCOUNTED_TIME = wholeWords(
  `(?:${wordList(`
    few several some coming next within half
    paar einige einigen wenige wenigen nächste nächsten kommende kommenden halbe halben
    quelques prochains prochaines demi
    unos unas pocos pocas algunos algunas próximos próximas medio media
    enkele aantal komende volgende
    kilka kilku najbliższe najbliższych pół
  `)}|couple\\s+of|half\\s+an?|par\\s+de)[\\s-]{1,3}${WORDS_BEFORE_UNIT}(?:${UNIT_OF_TIME}|(?:dniach|tygodniach|miesiącach)(?!\\p{L}))`,
)

const CLOCK = /^\d{1,2}:\d{2}$/
const PART_OF_CLOCK = /^\s?(?:uhr|h|pm|[ap]\.m\.?)(?!\p{L})/iu
const PART_OF_CLOCK_AFTER_AT = /^\s?am(?!\p{L})/iu
const WORD_AT = /(?<!\p{L})at\s+$/iu
const YEAR = /^(?:19|20)\d{2}$/
const TIME_WORD_BEFORE_YEAR =
  /(?<!\p{L})(?:in|by|until|till|since|during|before|after|early|mid|late|year|bis|ab|seit|jahr|en|avant|après|depuis|fin|année|hasta|desde|año|tegen|voor|sinds|jaar|w|do|od|roku)[\s-]{1,3}$/iu
const TIME_WORD_BEFORE_NAME =
  /(?<!\p{L})(?:in|until|till|since|during|before|after|early|mid|late|next|last|on|im|bis|ab|vor|seit|am|nächsten|letzten)[\s-]{1,3}$/iu
const LONGEST_CONTEXT = 40
const LONGEST_PART = 300
const REST_OF_FIRST_PART = /^(?:\s+(?:of|des|der|du|de|del|van)\s[^.,;:!?\n]*)?,/iu

const textBefore = (text: string, position: number): string => text.slice(Math.max(0, position - LONGEST_CONTEXT), position)
const textAfter = (text: string, position: number): string => text.slice(position, position + LONGEST_CONTEXT)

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
      const isName = partsOfNames.has(fact.written) && !TIME_WORD_BEFORE_NAME.test(textBefore(text, position))
      return isName ? null : place
    }
  }
}

const startOfNewPart = (language: Language): RegExp =>
  new RegExp(`[.,;:!?()\\n]|\\s[-–—]\\s|(?<!\\p{L})(?:${WORDS_THAT_START_A_NEW_PART[language]})(?!\\p{L})`, 'iu')

const isPromise = (text: string, { start, end }: Place, newPart: RegExp): boolean => {
  const partBefore = text.slice(Math.max(0, start - LONGEST_PART), start).split(newPart).at(-1) ?? ''
  const following = text.slice(end, end + LONGEST_PART)
  const isAtStart = partBefore.trim() === ''
  const [partAfter = ''] = (isAtStart ? following.replace(REST_OF_FIRST_PART, '') : following).split(newPart)
  return `${partBefore} | ${partAfter}`.match(NEGATION) === null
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
  const partsOfNames = new Set(plainNames.flatMap((name) => name.split(/\s+/)))
  const newPart = startOfNewPart(guessLanguage(text))
  const places = [
    ...findFacts(text).flatMap((fact) => placeOfTime(text, fact, partsOfNames) ?? []),
    ...placesOf(text, UNCOUNTED_TIME),
    ...EVENT_PATTERNS.flatMap((pattern) => placesOf(text, pattern)).filter((place) => isPromise(text, place, newPart)),
  ]
  const wholePlaces = places
    .filter((place) => !places.some((other) => isInside(place, other)))
    .toSorted((first, second) => first.start - second.start)
  return eachOnce(wholePlaces.map(({ start, end }) => text.slice(start, end)))
}
