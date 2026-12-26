import type { DateText } from './types'

const DAY = 86_400_000

// Dates are handled as UTC days, so changes to and from summer time cannot shift a count.
const toDay = (date: DateText): number => Date.parse(`${date}T00:00:00Z`) / DAY
const toText = (day: number): DateText => new Date(day * DAY).toISOString().slice(0, 10)

export function isDateText(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const day = toDay(text)
  return Number.isFinite(day) && toText(day) === text
}

export const daysBetween = (from: DateText, to: DateText): number => toDay(to) - toDay(from)

/** Working days after `from`, up to and including `to`. The day of arrival is day 0. */
export function workingDaysBetween(from: DateText, to: DateText, holidays: readonly DateText[]): number {
  let count = 0
  for (let day = toDay(from) + 1; day <= toDay(to); day++) {
    const weekday = new Date(day * DAY).getUTCDay()
    if (weekday !== 0 && weekday !== 6 && !holidays.includes(toText(day))) count++
  }
  return count
}

/** Today in the user's own time zone. */
export function today(now = new Date()): DateText {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
