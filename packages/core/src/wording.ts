const formatDate = (date: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(date))

export const formatDay = (date: string): string => formatDate(date, { day: 'numeric', month: 'long' })

export const formatDayWithYear = (date: string): string => `${formatDay(date)} ${formatDate(date, { year: 'numeric' })}`

export const formatDayWithWeekday = (date: string): string =>
  `${formatDate(date, { weekday: 'long' })} ${formatDay(date)}`

export const formatFullDay = (date: string): string =>
  `${formatDate(date, { weekday: 'long' })} ${formatDayWithYear(date)}`

export const quoted = (words: string): string => `“${words}”`

export const endWithFullStop = (text: string): string => {
  const trimmed = text.trim()
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

export const countOf = (amount: number, singular: string, plural = `${singular}s`): string =>
  `${amount} ${amount === 1 ? singular : plural}`

export const joinDetails = (...details: (string | null)[]): string => details.filter(Boolean).join(', ')

export const onOneLine = (text: string): string => text.replace(/\s+/g, ' ').trim()
