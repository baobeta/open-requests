import { expect, test } from 'vite-plus/test'
import { findRole, type PersonRole } from './roles.ts'

const roles: PersonRole[] = [
  { address: 'nora@bank.example', role: 'bank' },
  { address: 'mia@firm.example', role: 'client' },
]

test('shows the role that the firm keeps for an address, with any capitals', () => {
  expect(findRole('Nora@Bank.example', roles)).toBe('bank')
})

test('everybody with an address of the firm is a colleague, whatever the data says', () => {
  expect(findRole('tom@firm.example', roles)).toBe('colleague')
  expect(findRole('Mia@Firm.example', roles)).toBe('colleague')
})

test('does not guess a role from an address', () => {
  expect(findRole('anna@bank.example', roles)).toBe('not known')
})
