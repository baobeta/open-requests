import type { DateText } from './types'

const DAY = 86_400_000

const toUtcDay = (date: DateText): number => Date.parse(`${date}T00:00:00Z`) / DAY
const toText = (day: number): DateText => new Date(day * DAY).toISOString().slice(0, 10)

export function isDateText(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const day = toUtcDay(text)
  return Number.isFinite(day) && toText(day) === text
}

export const daysBetween = (from: DateText, to: DateText): number => toUtcDay(to) - toUtcDay(from)

export function workingDaysBetween(from: DateText, to: DateText, holidays: readonly DateText[]): number {
  let count = 0
  for (let day = toUtcDay(from) + 1; day <= toUtcDay(to); day++) {
    const weekday = new Date(day * DAY).getUTCDay()
    if (weekday !== 0 && weekday !== 6 && !holidays.includes(toText(day))) count++
  }
  return count
}

export function today(now = new Date()): DateText {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
