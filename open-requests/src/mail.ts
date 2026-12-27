export type Person = { name: string; address: string }

/** The fields every mail source must fill in. Outlook and Gmail both provide them. */
export type Email = {
  id: string
  /** ISO 8601 date and time, such as 2026-11-02T09:00:00Z */
  sentAt: string
  from: Person
  to: Person[]
  cc: Person[]
  subject: string
  body: string
}

/** Emails are ordered from oldest to newest. */
export type Thread = { id: string; emails: Email[] }

/** The only part that changes when stub mail is replaced by Outlook. */
export type MailSource = { readThreads(): Promise<Thread[]> }

export const FIRM_DOMAIN = 'firm.example'

export const isOutside = (person: Person): boolean =>
  !person.address.toLowerCase().endsWith(`@${FIRM_DOMAIN}`)
