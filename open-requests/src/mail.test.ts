import { expect, test } from 'vitest'
import { isOutside } from './mail.ts'

test.each([
  ['a client', 'anna@client.example', true],
  ['a colleague', 'tom@firm.example', false],
  ['a colleague written in capitals', 'Tom@FIRM.example', false],
  ['a domain that only ends like ours', 'eve@notfirm.example', true],
])('%s', (_name, address, outside) => {
  expect(isOutside({ name: 'Someone', address })).toBe(outside)
})
