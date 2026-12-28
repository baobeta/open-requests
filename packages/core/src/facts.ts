import { englishMonth, englishWeekday, weekdayOfDate } from './timeWords.ts'

export type CalendarDate = { day: number; month: number; year: number | null }

export type KnownDay = CalendarDate & { year: number }

export type Meaning =
  | { kind: 'text' }
  | { kind: 'number'; value: string }
  | { kind: 'ordinal'; value: string }
  | ({ kind: 'date' } & CalendarDate)
  | { kind: 'month'; month: number; year: number | null }
  | { kind: 'weekday'; weekday: number; date: CalendarDate | null }
  | { kind: 'period'; name: string }

export type Fact = { written: string; meaning: Meaning }

const asWritten = (written: string): string => `written ${written.toLowerCase()}`
const valueProof = (value: string | number): string => `value ${value}`
const dayOfMonthProof = (day: string | number): string => `day of month ${day}`
const dateProof = ({ day, month }: CalendarDate, year: number | null): string => `date ${day}.${month}.${year ?? ''}`
const monthProof = (month: number, year: number | null): string => `month ${month}.${year ?? ''}`
const weekdayProof = (weekday: number): string => `weekday ${weekday}`
const datedWeekdayProof = (weekday: number, date: CalendarDate): string =>
  `${weekdayProof(weekday)} ${dateProof(date, null)}`

const whenYearIsKnown = (year: number | null, proofs: (year: number) => string[]): string[] =>
  year === null ? [] : proofs(year)

export const proofsOfDay = (date: CalendarDate): string[] => [
  dateProof(date, null),
  ...whenYearIsKnown(date.year, (year) => [
    dateProof(date, year),
    valueProof(year),
    datedWeekdayProof(weekdayOfDate(year, date.month, date.day), date),
  ]),
]

const timeOf = ({ day, month }: CalendarDate, year: number): number => Date.UTC(year, month - 1, day)

const yearNearestTo = (sourceDay: KnownDay, date: CalendarDate): number => {
  const distance = (year: number): number => Math.abs(timeOf(date, year) - timeOf(sourceDay, sourceDay.year))
  return [sourceDay.year - 1, sourceDay.year + 1].reduce(
    (nearest, year) => (distance(year) < distance(nearest) ? year : nearest),
    sourceDay.year,
  )
}

const proofsOfMonth = (month: number, year: number | null): string[] => [
  monthProof(month, null),
  ...whenYearIsKnown(year, (knownYear) => [monthProof(month, knownYear), valueProof(knownYear)]),
]

const proofsOfMeaning = (meaning: Meaning): string[] => {
  switch (meaning.kind) {
    case 'text':
      return []
    case 'number':
    case 'ordinal':
      return [valueProof(meaning.value)]
    case 'date': {
      const { day, month, year } = meaning
      return [
        ...proofsOfDay(meaning),
        dayOfMonthProof(day),
        ...proofsOfMonth(month, year),
        ...whenYearIsKnown(year, (knownYear) => [weekdayProof(weekdayOfDate(knownYear, month, day))]),
      ]
    }
    case 'month':
      return proofsOfMonth(meaning.month, meaning.year)
    case 'weekday':
      return [
        weekdayProof(meaning.weekday),
        ...(meaning.date === null ? [] : [datedWeekdayProof(meaning.weekday, meaning.date)]),
      ]
    case 'period':
      return [`period ${meaning.name}`]
  }
}

export const proofsGivenBy = ({ written, meaning }: Fact): string[] => [asWritten(written), ...proofsOfMeaning(meaning)]

export const proofsFromDayOfSource = ({ meaning }: Fact, sourceDay: KnownDay): string[] => {
  if (meaning.kind !== 'date' || meaning.year !== null) return []
  const year = yearNearestTo(sourceDay, meaning)
  return [dateProof(meaning, year), datedWeekdayProof(weekdayOfDate(year, meaning.month, meaning.day), meaning)]
}

export const proofsAcceptedFor = ({ written, meaning }: Fact): string[] => {
  switch (meaning.kind) {
    case 'text':
      return [asWritten(written)]
    case 'number':
      return [asWritten(written), valueProof(meaning.value)]
    case 'ordinal':
      return [asWritten(written), valueProof(meaning.value), dayOfMonthProof(meaning.value)]
    case 'date':
      return [dateProof(meaning, meaning.year)]
    case 'month':
      return [monthProof(meaning.month, meaning.year)]
    case 'weekday':
      return [
        ...(meaning.date === null ? [] : [datedWeekdayProof(meaning.weekday, meaning.date)]),
        ...(meaning.date === null || meaning.date.year === null ? [weekdayProof(meaning.weekday)] : []),
      ]
    case 'period':
      return [`period ${meaning.name}`]
  }
}

export const writeInDigits = (meaning: Meaning): string | null => {
  switch (meaning.kind) {
    case 'number':
    case 'ordinal':
      return meaning.value
    case 'date':
      return [meaning.day, englishMonth(meaning.month), meaning.year ?? ''].join(' ').trim()
    default:
      return null
  }
}

const describeInEnglish = (meaning: Meaning): string | null => {
  switch (meaning.kind) {
    case 'text':
      return null
    case 'number':
    case 'ordinal':
      return `the number ${meaning.value}`
    case 'date':
      return writeInDigits(meaning)
    case 'month':
      return [englishMonth(meaning.month), meaning.year ?? ''].join(' ').trim()
    case 'weekday':
      return `a ${englishWeekday(meaning.weekday)}`
    case 'period':
      return meaning.name
  }
}

export const describeMeaning = ({ written, meaning }: Fact): string | null => {
  const description = describeInEnglish(meaning)
  const saysTheSame = description?.toLowerCase() === written.toLowerCase()
  const isInDigits = /\d/.test(written) && meaning.kind !== 'month'
  return saysTheSame || isInDigits ? null : description
}
