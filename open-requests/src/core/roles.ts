import { isSameAddress } from './addresses.ts'
import { isOutside } from './mail.ts'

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

export const findRole = (address: string, roles: PersonRole[]): FoundRole => {
  if (!isOutside({ name: address, address })) return 'colleague'
  const known = roles.find((person) => isSameAddress(person.address, address))
  return known?.role ?? ROLE_NOT_KNOWN
}
