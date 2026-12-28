export type Person = { name: string; address: string; isOwn?: boolean; isColleague?: boolean }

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

export const isOutside = ({ isOwn = false, isColleague = false }: Person): boolean => !isOwn && !isColleague
