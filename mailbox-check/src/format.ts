import type { Cause, DateText } from './domain/types'

const format = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const showDate = (date: DateText): string => format.format(new Date(`${date}T00:00:00Z`))

export const showDays = (days: number, unit = 'day'): string => `${days} ${unit}${days === 1 ? '' : 's'}`

export const CAUSE_TEXT: Record<Cause, { label: string; when: string; proof: string }> = {
  A: { label: 'Not seen', when: 'You had not opened or read it.', proof: 'The email is still unread' },
  B: { label: 'Not recognised', when: 'You read it, but did not see that it needed your reply.', proof: 'You were only copied' },
  C: { label: 'Forgotten', when: 'You meant to reply, then lost track.', proof: 'A flag or an unfinished draft' },
  D1: { label: 'Input missing from an outside party', when: 'You asked them in time, and they had not answered.', proof: 'You asked the grid company on day 1' },
  D2: { label: 'Input missing from a colleague', when: 'You asked them in time, and they had not answered.', proof: 'Your message to the colleague' },
  E: { label: 'No time', when: 'You had everything you needed, but other work came first.', proof: 'Your calendar for those days' },
  F: { label: 'Partly answered', when: 'You replied, but one question stayed open.', proof: 'The email and your reply, side by side' },
}
