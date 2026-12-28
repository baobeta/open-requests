import { describe, expect, test } from 'vite-plus/test'
import { describeFetchedMail, readFetchWish, readOwnAddress, readThreadPage } from './gmailFetch.ts'

const failed = (...words: string[]) => ({
  outcome: 'failed',
  reason: expect.stringMatching(new RegExp(words.join('.*'))),
})

describe('what to fetch', () => {
  test('is 50 threads of the last 30 days when nothing is said', () => {
    expect(readFetchWish({})).toEqual({ outcome: 'read', query: 'newer_than:30d', limit: 50 })
  })

  test('is what the person wants', () => {
    expect(readFetchWish({ query: 'from:client.example', limit: '200' })).toEqual({
      outcome: 'read',
      query: 'from:client.example',
      limit: 200,
    })
  })

  test.each(['0', '201', '2.5', 'many', ''])('a limit of "%s" is refused', (limit) => {
    expect(readFetchWish({ limit })).toEqual(failed('--limit', '1 to 200'))
  })

  test.each([
    ['Clients', 'label:"Clients" newer_than:30d'],
    [' Solar A/Open points ', 'label:"Solar A/Open points" newer_than:30d'],
  ])('is one label of the last 30 days: "%s"', (label, query) => {
    expect(readFetchWish({ label })).toEqual({ outcome: 'read', query, label: label.trim(), limit: 50 })
  })

  test.each([
    [{ label: 'Clients" in:anywhere "' }, 'quotation mark'],
    [{ label: 'Clients\\' }, 'backslash'],
    [{ label: ' ' }, '--label must not be empty'],
    [{ label: 'Clients', query: 'newer_than:90d' }, 'either --label or --query'],
  ])('a label that cannot be used is refused', (options, words) => {
    expect(readFetchWish(options)).toEqual(failed(words))
  })

  test('an empty query is refused', () => {
    expect(readFetchWish({ query: ' ' })).toEqual(failed('--query'))
  })
})

test('reads the address of the owner and a page of threads', () => {
  expect(readOwnAddress({ emailAddress: 'mia@mail.example' })).toBe('mia@mail.example')
  expect(readOwnAddress({})).toBeNull()
  expect(readThreadPage({ threads: [{ id: 'a' }, { id: 'b' }], nextPageToken: 'next' })).toEqual({
    ids: ['a', 'b'],
    nextPageToken: 'next',
  })
  expect(readThreadPage({ resultSizeEstimate: 0 })).toEqual({ ids: [], nextPageToken: null })
  expect(readThreadPage({ threads: 'none' })).toBeNull()
})

test.each([
  [
    { threadCount: 37, emailCount: 112, withoutTextCount: 2, hasMore: false },
    'Fetched 37 threads, 112 emails. 2 emails had no readable text.',
  ],
  [
    { threadCount: 1, emailCount: 1, withoutTextCount: 1, hasMore: false },
    'Fetched 1 thread, 1 email. 1 email had no readable text.',
  ],
  [{ threadCount: 0, emailCount: 0, withoutTextCount: 0, hasMore: false }, 'Fetched 0 threads, 0 emails.'],
  [
    { threadCount: 50, emailCount: 60, withoutTextCount: 0, hasMore: true },
    'Fetched 50 threads, 60 emails. More threads match and were not fetched. Use a larger --limit, at most 200, or another --query or --label.',
  ],
])('tells the person only counts', (counts, text) => {
  expect(describeFetchedMail(counts)).toBe(text)
})
