import { expect, test } from 'vite-plus/test'
import { markColleague, markColleagues } from './colleagues.ts'
import type { Person, Thread } from './mail.ts'

const DOMAIN = 'firm.example'
const anna: Person = { name: 'Anna Roth', address: 'anna@client.example' }
const tom: Person = { name: 'Tom Falk', address: 'tom@firm.example' }
const mia: Person = { name: 'Mia Berg', address: 'mia@firm.example', isOwn: true }

const makeThread = (from: Person, to: Person[] = [], cc: Person[] = []): Thread => ({
  id: 'a',
  emails: [{ id: 'a-1', sentAt: '2026-11-02T09:00:00Z', from, to, cc, subject: 'Visit', body: 'When?' }],
})

test('everybody with an address of the firm becomes a colleague, as sender, receiver and in copy', () => {
  expect(markColleagues([makeThread(tom, [anna, tom], [tom, anna])], DOMAIN)).toEqual([
    makeThread(
      { ...tom, isColleague: true },
      [anna, { ...tom, isColleague: true }],
      [{ ...tom, isColleague: true }, anna],
    ),
  ])
})

test.each([
  ['capital letters in the address', 'Tom@FIRM.example', DOMAIN],
  ['capital letters in the setting', 'tom@firm.example', 'Firm.Example'],
])('%s do not matter', (_name, address, domain) => {
  expect(markColleague({ name: 'Tom', address }, domain)).toEqual({ name: 'Tom', address, isColleague: true })
})

test.each(['eve@notfirm.example', 'eve@firm.example.other.example', 'eve@mail.firm.example', 'firm.example', ''])(
  'the address "%s" is not an address of the firm',
  (address) => {
    expect(markColleague({ name: 'Eve', address }, DOMAIN)).toEqual({ name: 'Eve', address })
  },
)

test('the owner of the mailbox stays the owner and does not become a colleague', () => {
  expect(markColleagues([makeThread(mia)], DOMAIN)).toEqual([makeThread(mia)])
})

test('without a domain nobody is a colleague, also when somebody was one before', () => {
  expect(markColleagues([makeThread(tom)], null)).toEqual([makeThread(tom)])
  expect(markColleagues([makeThread({ ...tom, isColleague: true })], null)).toEqual([makeThread(tom)])
  expect(markColleagues([makeThread({ ...tom, isColleague: true })], 'other.example')).toEqual([makeThread(tom)])
})

test('the given threads are not changed', () => {
  const threads = [makeThread(tom, [anna])]
  const before = structuredClone(threads)
  markColleagues(threads, DOMAIN)
  expect(threads).toEqual(before)
})
