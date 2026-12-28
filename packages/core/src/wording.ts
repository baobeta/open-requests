const formatDate = (date: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(date))

export const formatDay = (date: string): string => formatDate(date, { day: 'numeric', month: 'long' })

export const formatDayWithYear = (date: string): string => `${formatDay(date)} ${formatDate(date, { year: 'numeric' })}`

export const formatFullDay = (date: string): string =>
  `${formatDate(date, { weekday: 'long' })} ${formatDayWithYear(date)}`

const DATE_FOR_COMPUTERS = /\b\d{4}-\d{2}-\d{2}\b/g

const isRealDay = (date: string): boolean => {
  const time = Date.parse(date)
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(date)
}

export const writeDatesInWords = (text: string): string =>
  text.replace(DATE_FOR_COMPUTERS, (date) => (isRealDay(date) ? formatDay(date) : date))

export const quoted = (words: string): string => `“${words}”`

export const TRY_AGAIN_OR_TELL = 'Try again in a moment. If this stays, tell the person who runs this tool'

export const endWithFullStop = (text: string): string => {
  const trimmed = text.trim()
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

export const startWithCapital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

export const countOf = (amount: number, singular: string, plural = `${singular}s`): string =>
  `${amount} ${amount === 1 ? singular : plural}`

export const joinDetails = (...details: (string | null)[]): string => details.filter(Boolean).join(', ')

export const onOneLine = (text: string): string => text.replace(/\s+/g, ' ').trim()
