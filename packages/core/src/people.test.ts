import { expect, test } from 'vite-plus/test'
import { readFetchOfPerson } from './people.ts'

const lastFetch = {
  fetchedAt: '2026-11-12T09:05:00.000Z',
  query: 'label:"Clients" newer_than:30d',
  label: 'Clients',
  threadIds: ['b', 'a'],
  hasMore: true,
}

test('the last fetch of a person is read as it was saved', () => {
  expect(readFetchOfPerson(lastFetch)).toEqual(lastFetch)
})

test.each([null, undefined, {}, { ...lastFetch, threadIds: [7] }, { ...lastFetch, fetchedAt: 'yesterday' }])(
  'a last fetch that cannot be read counts as missing: %o',
  (stored) => {
    expect(readFetchOfPerson(stored)).toBeNull()
  },
)
