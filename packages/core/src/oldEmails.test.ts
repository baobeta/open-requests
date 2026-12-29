import { describe, expect, test } from 'vite-plus/test'
import type { Email, Thread } from './mail.ts'
import {
  chooseRemovalPause,
  describeKeptEmails,
  findOldThreadIds,
  forgetThreads,
  sortOutUnlisted,
} from './oldEmails.ts'
import type { FetchOfPerson } from './people.ts'

const NOW = new Date('2026-11-20T09:00:00.000Z')
const RULE = { keepEmailsDays: 90, now: NOW }
const EXACTLY_90_DAYS_AGO = '2026-08-22T09:00:00.000Z'
const LONGER_AGO = '2026-08-22T08:59:59.999Z'
const YESTERDAY = '2026-11-19T09:00:00.000Z'
const mia = { name: 'Mia Berg', address: 'mia@firm.example' }

const emailOf = (sentAt: string): Email => ({
  id: sentAt,
  sentAt,
  from: mia,
  to: [],
  cc: [],
  subject: 'Visit',
  body: 'When?',
})
const store = (id: string, sentAt: string[], lastEmailAt: string | null = null) => {
  const content: Thread = { id, emails: sentAt.map(emailOf) }
  return { threadId: id, content, fetchedAt: YESTERDAY, lastEmailAt }
}

describe('a conversation is old', () => {
  test.each([
    ['its last email is older than the setting says', [LONGER_AGO], ['a']],
    ['every email is older, whatever their order is', [LONGER_AGO, '2025-01-01T00:00:00.000Z'], ['a']],
    ['its last email is exactly as old as the setting says', [EXACTLY_90_DAYS_AGO], []],
    ['a new email came into an old conversation', [YESTERDAY, LONGER_AGO], []],
    ['its email comes from the future, because a clock is wrong', ['2027-01-01T00:00:00.000Z'], []],
  ])('when %s: %o', (_name, sentAt, oldIds) => {
    expect(findOldThreadIds([store('a', sentAt)], RULE)).toEqual(oldIds)
  })

  test.each([
    ['cannot be read', 'something else'],
    ['has no email', { id: 'a', emails: [] }],
    ['has a time that cannot be read', { id: 'a', emails: [emailOf('some day')] }],
  ])('by the day when it was fetched, when it %s', (_name, content) => {
    expect(findOldThreadIds([{ threadId: 'a', content, fetchedAt: LONGER_AGO, lastEmailAt: null }], RULE)).toEqual([
      'a',
    ])
    expect(findOldThreadIds([{ threadId: 'a', content, fetchedAt: YESTERDAY, lastEmailAt: null }], RULE)).toEqual([])
  })

  test('by its last email, also when that one has no text that can be read', () => {
    expect(findOldThreadIds([store('a', [LONGER_AGO], YESTERDAY)], RULE)).toEqual([])
    expect(findOldThreadIds([store('a', [LONGER_AGO], LONGER_AGO)], RULE)).toEqual(['a'])
    expect(findOldThreadIds([store('a', [YESTERDAY], LONGER_AGO)], RULE)).toEqual([])
  })

  test('and only the old ones of many are named', () => {
    const stored = [store('a', [LONGER_AGO]), store('b', [YESTERDAY]), store('c', [LONGER_AGO])]
    expect(findOldThreadIds(stored, RULE)).toEqual(['a', 'c'])
  })
})

describe('a conversation that Gmail does not list any more', () => {
  const FETCHED_AT = NOW.toISOString()
  const EXACTLY_29_DAYS_AGO = '2026-10-22T09:00:00.000Z'
  const LONGER_THAN_29_DAYS_AGO = '2026-10-22T08:59:59.999Z'
  const before: FetchOfPerson = {
    fetchedAt: YESTERDAY,
    query: 'label:"Clients" newer_than:30d',
    label: 'Clients',
    threadIds: ['listed', 'a'],
    hasMore: false,
    leftOutCount: 0,
    withoutTextCount: 0,
    leftOutIds: [],
    withoutTextOf: {},
  }
  const fetched = { ...before, fetchedAt: FETCHED_AT, threadIds: ['listed'] }
  const listed = store('listed', [LONGER_THAN_29_DAYS_AGO])

  test('stays with its result when its last email is only too old for the list', () => {
    const stored = [store('a', [LONGER_THAN_29_DAYS_AGO]), listed]
    expect(sortOutUnlisted(stored, before, fetched)).toEqual({
      removedIds: [],
      lastFetch: { ...fetched, threadIds: ['listed', 'a'] },
    })
  })

  test.each([
    ['its last email is new, so it was deleted or lost its label', [EXACTLY_29_DAYS_AGO], null],
    ['its last email has no text but is new', [LONGER_THAN_29_DAYS_AGO], YESTERDAY],
  ])('leaves when %s', (_name, sentAt, lastEmailAt) => {
    expect(sortOutUnlisted([store('a', sentAt, lastEmailAt), listed], before, fetched)).toEqual({
      removedIds: ['a'],
      lastFetch: fetched,
    })
  })

  test('leaves when the settings name another label now, whatever its age is', () => {
    const ofOtherLabel = { ...fetched, label: 'Projects' }
    const stored = [store('a', [LONGER_THAN_29_DAYS_AGO]), listed]
    expect(sortOutUnlisted(stored, before, ofOtherLabel)).toEqual({ removedIds: ['a'], lastFetch: ofOtherLabel })
    expect(sortOutUnlisted(stored, null, fetched)).toEqual({ removedIds: ['a'], lastFetch: fetched })
  })

  test.each([
    ['it has no readable text any more', { withoutTextOf: { a: 1 } }],
    ['it was gone before it could be read', { leftOutIds: ['a'] }],
  ])('leaves when Gmail did list it but %s, whatever its age is', (_name, change) => {
    const stored = [store('a', [LONGER_THAN_29_DAYS_AGO]), listed]
    const read = { ...fetched, ...change }
    expect(sortOutUnlisted(stored, before, read)).toEqual({ removedIds: ['a'], lastFetch: read })
  })
})

test('a list without the old conversations is still complete, and nothing else in it changes', () => {
  const lastFetch = {
    fetchedAt: YESTERDAY,
    query: 'label:"Clients" newer_than:30d',
    label: 'Clients',
    threadIds: ['b', 'a', 'c'],
    hasMore: true,
    leftOutCount: 1,
    withoutTextCount: 2,
    leftOutIds: ['d'],
    withoutTextOf: { b: 2 },
  }
  expect(forgetThreads(lastFetch, ['a', 'c'])).toEqual({ ...lastFetch, threadIds: ['b'] })
  expect(lastFetch.threadIds).toEqual(['b', 'a', 'c'])
})

test('old conversations are looked for once a day, and again after a minute when the database did not answer', () => {
  expect(chooseRemovalPause('removed')).toBe(24 * 60 * 60_000)
  expect(chooseRemovalPause('failed')).toBe(60_000)
})

test('a person reads how long emails are kept', () => {
  expect(describeKeptEmails(90)).toBe(
    'A conversation is deleted here 90 days after its last email. While its last email is less than 29 days old, it also leaves when you delete it in Gmail or take its label away.',
  )
  expect(describeKeptEmails(31)).toContain('31 days')
})
