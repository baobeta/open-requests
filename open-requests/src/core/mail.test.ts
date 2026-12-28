import { expect, test } from 'vite-plus/test'
import { isOutside } from './mail.ts'

test.each([
  ['a client', 'anna@client.example', true],
  ['a colleague', 'tom@firm.example', false],
  ['a colleague written in capitals', 'Tom@FIRM.example', false],
  ['a domain that only ends like ours', 'eve@notfirm.example', true],
])('%s', (_name, address, outside) => {
  expect(isOutside({ name: 'Someone', address })).toBe(outside)
})

test('the owner of the mailbox is not outside, whatever the domain is', () => {
  expect(isOutside({ name: 'Mia Berg', address: 'mia@mail.example', isOwn: true })).toBe(false)
  expect(isOutside({ name: 'Mia Berg', address: 'mia@mail.example', isOwn: false })).toBe(true)
})
