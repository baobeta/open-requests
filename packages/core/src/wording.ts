export type Clock = { now: Date; timeZone: string }

const DAY_WITHOUT_TIME = /^\d{4}-\d{2}-\d{2}$/

const TIME_ZONE_WITHOUT_AN_OWN_ONE = 'UTC'

export const chooseTimeZone = (named: string | undefined): string => {
  if (named === undefined) return TIME_ZONE_WITHOUT_AN_OWN_ONE
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: named }).resolvedOptions().timeZone
  } catch {
    return TIME_ZONE_WITHOUT_AN_OWN_ONE
  }
}

const formatDate = (date: string, timeZone: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: DAY_WITHOUT_TIME.test(date) ? 'UTC' : timeZone }).format(
    new Date(date),
  )

export const formatDay = (date: string, timeZone: string): string =>
  formatDate(date, timeZone, { day: 'numeric', month: 'long' })

export const formatDayWithYear = (date: string, timeZone: string): string =>
  `${formatDay(date, timeZone)} ${formatDate(date, timeZone, { year: 'numeric' })}`

export const formatFullDay = (date: string, timeZone: string): string =>
  `${formatDate(date, timeZone, { weekday: 'long' })} ${formatDayWithYear(date, timeZone)}`

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000

const countDaysSince = (date: string, { now, timeZone }: Clock): number => {
  const startOf = (time: string) => Date.parse(`${formatDayWithYear(time, timeZone)} UTC`)
  return (startOf(now.toISOString()) - startOf(date)) / MILLISECONDS_PER_DAY
}

const nameRecentDay = (date: string, clock: Clock): 'today' | 'yesterday' | null => {
  const days = countDaysSince(date, clock)
  if (days === 0) return 'today'
  return days === 1 ? 'yesterday' : null
}

export const isYesterday = (date: string, clock: Clock): boolean => nameRecentDay(date, clock) === 'yesterday'

export const describeWhen = (date: string, clock: Clock): string =>
  nameRecentDay(date, clock) ?? `on ${formatDay(date, clock.timeZone)}`

export const describeSince = (date: string, clock: Clock): string =>
  `since ${nameRecentDay(date, clock) ?? formatDay(date, clock.timeZone)}`

const DATE_FOR_COMPUTERS = /\b\d{4}-\d{2}-\d{2}\b/g

const isRealDay = (date: string): boolean => {
  const time = Date.parse(date)
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(date)
}

export const writeDatesInWords = (text: string): string =>
  text.replace(DATE_FOR_COMPUTERS, (date) => (isRealDay(date) ? formatDay(date, 'UTC') : date))

export const quoted = (words: string): string => `“${words}”`

export const TRY_AGAIN_OR_TELL = 'Try again in a moment. If this stays, tell the person who runs this tool'

export const endWithFullStop = (text: string): string => {
  const trimmed = text.trim()
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

export const startWithCapital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

export const countOf = (amount: number, singular: string, plural = `${singular}s`): string =>
  `${amount} ${amount === 1 ? singular : plural}`

const MINUTES_PER_HOUR = 60
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR
export const MILLISECONDS_PER_MINUTE = 60_000

export const countMinutesSince = (time: string, now: Date): number =>
  Math.floor((now.getTime() - Date.parse(time)) / MILLISECONDS_PER_MINUTE)

export const describeAge = (time: string, now: Date): string => {
  const minutes = countMinutesSince(time, now)
  if (minutes < 1) return 'just now'
  if (minutes < MINUTES_PER_HOUR) return `${countOf(minutes, 'minute')} ago`
  return minutes < MINUTES_PER_DAY
    ? `${countOf(Math.floor(minutes / MINUTES_PER_HOUR), 'hour')} ago`
    : `${countOf(Math.floor(minutes / MINUTES_PER_DAY), 'day')} ago`
}

export const joinDetails = (...details: (string | null)[]): string => details.filter(Boolean).join(', ')

export const onOneLine = (text: string): string => text.replace(/\s+/g, ' ').trim()
