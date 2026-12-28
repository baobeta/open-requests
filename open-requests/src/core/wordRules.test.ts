import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import { findWithWordRules } from './wordRules.ts'

const { mia, anna } = inventedPeople
const ask = { day: '2026-11-02', from: anna, to: [mia], body: 'Hi Mia. When is the visit? Thanks.' }

test('finds a sentence with a question mark', () => {
  const { thread } = makeCase('x', 'direct', 'Visit', [ask])
  expect(findWithWordRules(thread)).toEqual([{ emailId: 'x-1', quote: 'When is the visit?', status: 'open' }])
})

test('treats any later reply from the firm as an answer', () => {
  const { thread } = makeCase('x', 'holding-reply', 'Visit', [
    ask,
    { day: '2026-11-03', from: mia, to: [anna], body: 'I will check.' },
  ])
  expect(findWithWordRules(thread)).toMatchObject([{ status: 'answered' }])
})

test('treats a later reply from the owner of the mailbox as an answer, and lists none of their questions', () => {
  const owner = { name: 'Mia Berg', address: 'mia@mail.example', isOwn: true }
  const reply = { day: '2026-11-03', from: owner, to: [anna], body: 'On Monday. Does that suit you?' }
  const { thread } = makeCase('x', 'answered', 'Visit', [ask, reply])
  expect(findWithWordRules(thread)).toEqual([{ emailId: 'x-1', quote: 'When is the visit?', status: 'answered' }])
})

test('ignores questions from our own firm', () => {
  const { thread } = makeCase('x', 'no-question', 'Visit', [{ ...ask, from: mia, to: [anna] }])
  expect(findWithWordRules(thread)).toEqual([])
})
