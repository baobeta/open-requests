import { expect, test } from 'vite-plus/test'
import { buildLabelQuery, findLabelProblem, readHistoryId, readOwnAddress, readThreadPage } from './gmailFetch.ts'

test('asks Gmail for one label of the last 30 days', () => {
  expect(buildLabelQuery('Solar A/Open points')).toBe('label:"Solar A/Open points" newer_than:30d')
})

test.each([
  ['Clients" in:anywhere "', 'quotation mark'],
  ['Clients\\', 'backslash'],
  ['', 'must not be empty'],
])('the label "%s" cannot be used', (label, words) => {
  expect(findLabelProblem('GMAIL_LABEL', label)).toMatch(new RegExp(`^GMAIL_LABEL .*${words}`))
})

test('a usual label can be used', () => {
  expect(findLabelProblem('GMAIL_LABEL', 'Clients')).toBeNull()
})

test('reads the address of the owner and a page of threads', () => {
  expect(readOwnAddress({ emailAddress: 'mia@mail.example' })).toBe('mia@mail.example')
  expect(readOwnAddress({})).toBeNull()
  expect(readHistoryId({ emailAddress: 'mia@mail.example', historyId: '1000' })).toBe('1000')
  expect(readHistoryId({ emailAddress: 'mia@mail.example' })).toBeNull()
  expect(readThreadPage({ threads: [{ id: 'a' }, { id: 'b' }], nextPageToken: 'next' })).toEqual({
    ids: ['a', 'b'],
    nextPageToken: 'next',
  })
  expect(readThreadPage({ resultSizeEstimate: 0 })).toEqual({ ids: [], nextPageToken: null })
  expect(readThreadPage({ threads: 'none' })).toBeNull()
})
