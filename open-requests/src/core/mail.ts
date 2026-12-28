export type Person = { name: string; address: string; isOwn?: boolean }

export type Email = {
  id: string
  sentAt: string
  from: Person
  to: Person[]
  cc: Person[]
  subject: string
  body: string
}

export type Thread = { id: string; emails: Email[] }

export const FIRM_DOMAIN = 'firm.example'

export const isOutside = (person: Person): boolean =>
  !person.isOwn && !person.address.toLowerCase().endsWith(`@${FIRM_DOMAIN}`)
