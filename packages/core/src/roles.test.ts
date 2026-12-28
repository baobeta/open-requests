import { expect, test } from 'vite-plus/test'
import { findRole, type PersonRole } from './roles.ts'

const roles: PersonRole[] = [
  { address: 'nora@bank.example', role: 'bank' },
  { address: 'mia@firm.example', role: 'client' },
]

test('shows the role that the firm keeps for an address, with any capitals', () => {
  expect(findRole({ address: 'Nora@Bank.example' }, roles)).toBe('bank')
})

test('everybody who is marked as a colleague is one, whatever the data says', () => {
  expect(findRole({ address: 'tom@firm.example', isColleague: true }, roles)).toBe('colleague')
  expect(findRole({ address: 'mia@firm.example', isColleague: true }, roles)).toBe('colleague')
})

test('does not guess a role from an address', () => {
  expect(findRole({ address: 'anna@bank.example' }, roles)).toBe('not known')
  expect(findRole({ address: 'tom@firm.example' }, roles)).toBe('not known')
})
