import { expect, test } from 'vite-plus/test'
import { isOutside } from './mail.ts'

const someone = { name: 'Someone', address: 'someone@mail.example' }

test.each([
  ['somebody without a sign is outside', {}, true],
  ['a colleague is not outside', { isColleague: true }, false],
  ['the owner of the mailbox is not outside', { isOwn: true }, false],
  ['somebody who is said to be neither is outside', { isOwn: false, isColleague: false }, true],
])('%s, whatever the address is', (_name, signs, outside) => {
  expect(isOutside({ ...someone, ...signs })).toBe(outside)
  expect(isOutside({ ...someone, address: 'tom@firm.example', ...signs })).toBe(outside)
})
