import {
  describeMeaning,
  proofsAcceptedFor,
  proofsFromDayOfSource,
  proofsGivenBy,
  proofsOfDay,
  writeInDigits,
  type Fact,
  type KnownDay,
  type Meaning,
} from './facts.ts'
import { guessLanguage, type Language } from './languages.ts'
import { ALREADY_READ, ANY_SCALE_AFTER_DIGITS, readNumbersInWords, scaleOfWord } from './numberWords.ts'
import {
  ANY_DAY_IN_WORDS,
  ANY_DAY_WITHOUT_MONTH,
  ANY_FULL_MONTH,
  ANY_MONTH,
  dayOfWords,
  isDayWithoutMonth,
  isMonthName,
  isMorningGreeting,
  monthNumber,
  PERIODS,
  WEEKDAY,
  weekdayNumber,
} from './timeWords.ts'
import { withoutHiddenCharacters } from './words.ts'

type TextFeatures = { language: Language; decimalMarks: Set<string> }

export type FoundFact = Fact & { position: number; length: number }

type ReadMatch = (match: RegExpExecArray, text: string, features: TextFeatures) => Fact[] | null

type FindFacts = (text: string, features: TextFeatures) => { position: number; length: number; facts: Fact[] }[]

export type DatedText = { text: string; day: string }

export type UnknownFact = { written: string; meaning: string | null }

const DAYS_IN_LONGEST_MONTH = 31
const MONTHS_IN_YEAR = 12
const CENTURY_OF_SHORT_YEARS = 2000
const LONGEST_SHORT_YEAR = 2
const THOUSAND = 1000
const DIGITS_IN_THOUSANDS_GROUP = 3
const PRECISE_DIGITS = 15
const LONGEST_CONTEXT = 24

const YEAR = '((?:19|20)\\d{2})(?!\\d|[.,]\\d)'
const DAY_ENDING = '(?:st|nd|rd|th|er|\\.)?'
const BEFORE_MONTH = "(?:[\\s-]+(?:of\\s+|de\\s+)?|\\s+d')"
const YEAR_AFTER_MONTH = `\\.?,?[\\s-]+(?:de\\s+|del\\s+)?${YEAR}`
const MONTH_AND_YEAR = `(${ANY_MONTH})(?!\\p{L})(?:${YEAR_AFTER_MONTH})?`
const RANGE_WORD = '(?:\\s*[-–—]\\s*|\\s+(?:to|and|or|until|bis|und|oder|à|et|au|y|al|en|tot|do|i)\\s+)'

const WORDS_BETWEEN_WEEKDAY_AND_DATE = /^[\s,]*(?:(?:the|den|dem|der|le|el|de|dnia)\s+)?$/iu

const DAY_IS_CERTAIN_BEFORE =
  /(?:(?<!\p{L})(?:on|by|until|till|before|after|since|am|bis|vom|zum|seit|den|dem|der|op|vanaf|tot|le|du|au|el|del|al|dnia|do|od)\s+|\d\.\s*[-–—]\s*)$/iu
const DAY_IS_CERTAIN_AFTER = /^(?:\s*[-–—]\s*\d|[,;:)]|\s+\p{Ll})/u

const textBefore = (text: string, position: number): string =>
  text.slice(Math.max(0, position - LONGEST_CONTEXT), position)
const textAfter = (text: string, position: number): string => text.slice(position, position + LONGEST_CONTEXT)

const factOf = (written: string, meaning: Meaning): Fact[] => [{ written, meaning }]

const onlyAsWritten = (written: string): Fact[] => factOf(written, { kind: 'text' })

const readNumber = (written: string, value: string | null, kind: 'number' | 'ordinal' = 'number'): Fact[] =>
  value === null ? onlyAsWritten(written) : factOf(written, { kind, value })

const readDate = (written: string, day: number, month: number, year: number | null): Fact[] | null =>
  day >= 1 && day <= DAYS_IN_LONGEST_MONTH && month >= 1 && month <= MONTHS_IN_YEAR
    ? factOf(written, { kind: 'date', day, month, year })
    : null

const readYear = (digits: string | undefined): number | null => {
  if (digits === undefined) return null
  return digits.length === LONGEST_SHORT_YEAR ? CENTURY_OF_SHORT_YEARS + Number(digits) : Number(digits)
}

const withoutNeedlessZeros = (whole: string, fraction: string): string => {
  const shortWhole = whole.replace(/^0+(?=\d)/, '')
  const shortFraction = fraction.replace(/0+$/, '')
  return shortFraction === '' ? shortWhole : `${shortWhole}.${shortFraction}`
}

const findDecimalMarks = (text: string): Set<string> => {
  const decimals = [...text.matchAll(/(?<![\d.,])(\d+)([.,])(\d+)(?!\d|[.,]\d)/g)]
  return new Set(
    decimals.flatMap(([, whole = '', mark = '', fraction = '']) =>
      fraction.length !== DIGITS_IN_THOUSANDS_GROUP || whole === '0' ? [mark] : [],
    ),
  )
}

const readSingleMark = (
  whole: string,
  mark: string,
  fraction: string,
  decimalMarks: Set<string>,
  isMultiplied: boolean,
) => {
  const canBeThousands = fraction.length === DIGITS_IN_THOUSANDS_GROUP && /^[1-9]\d{0,2}$/.test(whole)
  if (!canBeThousands || isMultiplied) return withoutNeedlessZeros(whole, fraction)
  const otherMark = mark === '.' ? ',' : '.'
  const isUnsure = decimalMarks.has(mark) && !decimalMarks.has(otherMark)
  return isUnsure ? null : withoutNeedlessZeros(whole + fraction, '')
}

const readDigits = (digits: string, decimalMarks: Set<string>, isMultiplied: boolean): string | null => {
  const compact = digits.replace(/[ '’]/g, '')
  const marks = compact.match(/[.,]/g) ?? []
  const [firstMark] = marks
  const lastMark = marks.at(-1)
  if (firstMark === undefined || lastMark === undefined) return withoutNeedlessZeros(compact, '')
  const parts = compact.split(/[.,]/)
  const fraction = parts.at(-1) ?? ''
  const isGrouped = compact !== digits
  if (marks.length === 1 && isGrouped) return withoutNeedlessZeros(parts[0] ?? '', fraction)
  if (marks.length === 1) return readSingleMark(parts[0] ?? '', firstMark, fraction, decimalMarks, isMultiplied)
  const hasDecimals = firstMark !== lastMark
  const groups = hasDecimals ? parts.slice(0, -1) : parts
  const marksBetweenGroups = hasDecimals ? marks.slice(0, -1) : marks
  const isGroupedInThousands =
    marksBetweenGroups.every((mark) => mark === firstMark) && /^\d{1,3}(?: \d{3})+$/.test(groups.join(' '))
  return isGroupedInThousands ? withoutNeedlessZeros(groups.join(''), hasDecimals ? fraction : '') : null
}

const multiply = (value: string | null, multiplier: number): string | null =>
  value === null ? null : String(Number((Number(value) * multiplier).toPrecision(PRECISE_DIGITS)))

const readTwoOrders = (written: string, first: number, second: number, year: number | null): Fact[] | null => {
  if (first > MONTHS_IN_YEAR || first === second) return readDate(written, first, second, year)
  return second > MONTHS_IN_YEAR ? readDate(written, second, first, year) : onlyAsWritten(written)
}

const isVerbMay = (written: string, month: string, year: string | undefined): boolean =>
  month === 'may' && year === undefined && !/\d(?:st|nd|rd|th)|\sof\s/i.test(written)

const readDayAndMonth: ReadMatch = ([written, day, month = '', year]) =>
  isVerbMay(written, month, year) ? null : readDate(written, Number(day), monthNumber(month), readYear(year))

const readMonthAndDay: ReadMatch = ([written, month = '', day, year]) =>
  isVerbMay(written, month, year) ? null : readDate(written, Number(day), monthNumber(month), readYear(year))

const readDayInWords: ReadMatch = ([written, day = '', month = '', year], _text, { language }) => {
  const isNumberBeforeMonth = language === 'english' && !/\sof\s/i.test(written)
  return isNumberBeforeMonth ? null : readDate(written, dayOfWords(day), monthNumber(month), readYear(year))
}

const readDayWithoutMonth: ReadMatch = ({ 0: written, index }, text) =>
  isDayWithoutMonth(textBefore(text, index), textAfter(text, index + written.length))
    ? readNumber(written, String(dayOfWords(written)), 'ordinal')
    : null

const readMonth: ReadMatch = ({ 0: written, 1: name = '', 2: year, index }, text, { language }) => {
  const isMonth =
    year !== undefined || isMonthName(name, textBefore(text, index), textAfter(text, index + written.length), language)
  return isMonth ? factOf(written, { kind: 'month', month: monthNumber(name), year: readYear(year) }) : null
}

const facts =
  (pattern: RegExp, read: ReadMatch): FindFacts =>
  (text, features) =>
    [...text.matchAll(pattern)].flatMap((match) => {
      const found = read(match, text, features)
      return found === null ? [] : [{ position: match.index, length: match[0].length, facts: found }]
    })

const findPeriods: FindFacts[] = PERIODS.map(({ name, pattern }) =>
  facts(new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'giu'), ({ 0: written, index }, text) =>
    isMorningGreeting(written, textAfter(text, index + written.length))
      ? null
      : factOf(written, { kind: 'period', name }),
  ),
)

const findNumbersInWords: FindFacts = (text) =>
  readNumbersInWords(text).map(({ position, written, value }) => ({
    position,
    length: written.length,
    facts: readNumber(written, String(value)),
  }))

const FINDERS: FindFacts[] = [
  facts(/(?<![\p{L}\d])(?:[kcm]?m[23]|CO2|H2O?)(?![\p{L}\d])/gu, () => []),
  facts(/(?<!\d)(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?!\d)/g, ([written, year, , month, day]) =>
    readDate(written, Number(day), Number(month), readYear(year)),
  ),
  facts(/(?<![\d.,])(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?!\d|[./-]\d)/g, ([written, first, mark, second, year]) =>
    mark === '.'
      ? readDate(written, Number(first), Number(second), readYear(year))
      : readTwoOrders(written, Number(first), Number(second), readYear(year)),
  ),
  facts(
    new RegExp(
      `(?<![\\d.,:/])(\\d{1,2})${DAY_ENDING}(?=${RANGE_WORD}\\d{1,2}${DAY_ENDING}${BEFORE_MONTH}${MONTH_AND_YEAR})`,
      'giu',
    ),
    readDayAndMonth,
  ),
  facts(new RegExp(`(?<![\\d.,:/])(\\d{1,2})${DAY_ENDING}${BEFORE_MONTH}${MONTH_AND_YEAR}`, 'giu'), readDayAndMonth),
  facts(new RegExp(`(?<!\\p{L})(${ANY_DAY_IN_WORDS})${BEFORE_MONTH}${MONTH_AND_YEAR}`, 'giu'), readDayInWords),
  facts(
    new RegExp(
      `(?<!\\p{L})(${ANY_MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\p{L}\\d]|[.,:]\\d|\\s?%)(?:,?\\s+${YEAR})?`,
      'giu',
    ),
    readMonthAndDay,
  ),
  facts(/(?<![\d.,])(\d{1,2})\.(\d{1,2})\.(?!\d)/g, ({ 0: written, 1: day, 2: month, index }, text) =>
    DAY_IS_CERTAIN_BEFORE.test(textBefore(text, index)) ||
    DAY_IS_CERTAIN_AFTER.test(textAfter(text, index + written.length))
      ? readDate(written, Number(day), Number(month), null)
      : null,
  ),
  facts(new RegExp(`(?<![\\p{L}\\p{N}])(${ANY_MONTH})${YEAR_AFTER_MONTH}`, 'giu'), readMonth),
  facts(new RegExp(`(?<![\\p{L}\\p{N}])(${ANY_FULL_MONTH})(?![\\p{L}\\p{N}])`, 'giu'), readMonth),
  facts(new RegExp(`(?<![\\p{L}\\p{N}])${WEEKDAY}(?![\\p{L}\\p{N}])`, 'giu'), ([written, name = '']) =>
    factOf(written, { kind: 'weekday', weekday: weekdayNumber(name), date: null }),
  ),
  ...findPeriods,
  facts(new RegExp(`(?<!\\p{L})(?:${ANY_DAY_WITHOUT_MONTH})(?!\\p{L})`, 'giu'), readDayWithoutMonth),
  facts(/(?<![\d:.,])0?(\d{1,2}:\d{2})(?![\d:])/g, ([, time = '']) => onlyAsWritten(time)),
  facts(
    /(?<![\p{L}\p{N}])(?!(?:EUR|USD|CHF|GBP|PLN|ca)\d)[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]+\d+(?:[.,]\d+)*[\p{L}\d]*/giu,
    ([written]) => onlyAsWritten(written),
  ),
  facts(/(?<!\d)(\d{1,2})(?:st|nd|rd|th)(?!\p{L})/giu, ([written, digits = '']) =>
    readNumber(written, withoutNeedlessZeros(digits, ''), 'ordinal'),
  ),
  facts(
    new RegExp(
      `(?<!\\d)(\\d{1,3}(?:[ '’]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)*)(?!\\d)(?:\\s?(${ANY_SCALE_AFTER_DIGITS})(?!\\p{L})|(k)(?=€|EUR|(?!\\p{L}))|[kcm]?m[23](?![\\p{L}\\d]))?`,
      'giu',
    ),
    ([written, digits = '', scaleWord, thousands], _text, { decimalMarks }) => {
      const scale = scaleWord ? scaleOfWord(scaleWord) : thousands ? THOUSAND : null
      const value = readDigits(digits, decimalMarks, scale !== null)
      return scale === null ? readNumber(digits, value) : readNumber(written, multiply(value, scale))
    },
  ),
  findNumbersInWords,
  facts(/[^\P{N}0-9]+/gu, ([written]) => onlyAsWritten(written)),
]

type ReadText = { text: string; found: FoundFact[] }

const markAsRead = (text: string, places: { position: number; length: number }[]): string => {
  const unread = places.map(({ position }, index) => {
    const placeBefore = places[index - 1]
    return text.slice(placeBefore ? placeBefore.position + placeBefore.length : 0, position)
  })
  const lastPlace = places.at(-1)
  const rest = text.slice(lastPlace ? lastPlace.position + lastPlace.length : 0)
  return places.map(({ length }, index) => `${unread[index] ?? ''}${ALREADY_READ.repeat(length)}`).join('') + rest
}

const joinWeekdayWithDate = (text: string, fact: FoundFact, next: FoundFact | undefined): Fact => {
  const { written, meaning, position, length } = fact
  if (meaning.kind !== 'weekday' || next?.meaning.kind !== 'date') return { written, meaning }
  const between = textAfter(text, position + length).slice(0, Math.max(0, next.position - position - length))
  const isNextToDate =
    position + length + between.length === next.position && WORDS_BETWEEN_WEEKDAY_AND_DATE.test(between)
  return { written, meaning: isNextToDate ? { ...meaning, date: next.meaning } : meaning }
}

export const findFacts = (wholeText: string): FoundFact[] => {
  const features = { language: guessLanguage(wholeText), decimalMarks: findDecimalMarks(wholeText) }
  const { found } = FINDERS.reduce<ReadText>(
    ({ text, found: foundBefore }, find) => {
      const places = find(text, features)
      const foundNow = places.flatMap(({ facts: read, ...place }) => read.map((fact) => ({ ...fact, ...place })))
      return { text: markAsRead(text, places), found: [...foundBefore, ...foundNow] }
    },
    { text: wholeText, found: [] },
  )
  return found.toSorted((first, second) => first.position - second.position)
}

const factsIn = (writtenText: string): Fact[] => {
  const wholeText = withoutHiddenCharacters(writtenText)
  const inOrder = findFacts(wholeText)
  return inOrder.map((fact, index) => joinWeekdayWithDate(wholeText, fact, inOrder[index + 1]))
}

export const withValuesInDigits = (writtenText: string): string => {
  const wholeText = withoutHiddenCharacters(writtenText)
  const values = findFacts(wholeText).flatMap(({ position, written, meaning }) => {
    const value = writeInDigits(meaning)
    return value === null ? [] : [{ position, end: position + written.length, value }]
  })
  const rewritten = values.map(
    ({ position, value }, index) => `${wholeText.slice(values[index - 1]?.end ?? 0, position)} ${value} `,
  )
  return rewritten.join('') + wholeText.slice(values.at(-1)?.end ?? 0)
}

const readDay = (writtenDay: string): KnownDay => {
  const [year = 0, month = 0, day = 0] = writtenDay.split('-').map(Number)
  return { day, month, year }
}

const proofsOfDatedText = ({ text, day }: DatedText): string[] => {
  const sourceDay = readDay(day)
  return [
    ...proofsOfDay(sourceDay),
    ...factsIn(text).flatMap((fact) => [...proofsGivenBy(fact), ...proofsFromDayOfSource(fact, sourceDay)]),
  ]
}

export const findUnknownFacts = (message: string, texts: string[], datedTexts: DatedText[] = []): UnknownFact[] => {
  const known = new Set([...texts.flatMap(factsIn).flatMap(proofsGivenBy), ...datedTexts.flatMap(proofsOfDatedText)])
  const unknown = factsIn(message).filter((fact) => !proofsAcceptedFor(fact).some((proof) => known.has(proof)))
  const byWriting = new Map(unknown.toReversed().map((fact) => [fact.written.toLowerCase(), fact]))
  return unknown
    .filter((fact) => byWriting.get(fact.written.toLowerCase()) === fact)
    .map((fact) => ({ written: fact.written, meaning: describeMeaning(fact) }))
}
