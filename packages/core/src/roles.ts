import { isSameAddress } from './addresses.ts'
import type { Person } from './mail.ts'

export const ROLES = [
  'client',
  'bank',
  'authority',
  'grid company',
  'notary',
  'supplier',
  'outside partner',
  'neighbour',
  'colleague',
] as const

export type Role = (typeof ROLES)[number]

export type PersonRole = { address: string; role: Role }

export const ROLE_NOT_KNOWN = 'not known'

export type FoundRole = Role | typeof ROLE_NOT_KNOWN

export type PersonWithSigns = Omit<Person, 'name'>

export const findRole = ({ address, isColleague }: PersonWithSigns, roles: PersonRole[]): FoundRole => {
  if (isColleague) return 'colleague'
  const known = roles.find((person) => isSameAddress(person.address, address))
  return known?.role ?? ROLE_NOT_KNOWN
}
