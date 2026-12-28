import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import {
  chooseFetchedThreads,
  nameGmailMailbox,
  readFetchedMail,
  readLastFetch,
  writeLastFetch,
  type LastFetch,
} from './fetchedMail.ts'

const owner = { name: 'Mia Berg', address: 'mia@mail.example', isOwn: true }
const makeThread = (id: string) =>
  makeCase(id, 'direct', 'Visit', [
    { day: '2026-11-02', from: inventedPeople.anna, to: [owner], body: 'When is the visit?' },
  ]).thread
const lastFetch: LastFetch = {
  fetchedAt: '2026-11-12T09:00:00.000Z',
  ownAddress: 'mia@mail.example',
  query: 'newer_than:30d',
  threadIds: ['second', 'first'],
}
const askToFetch = { outcome: 'failed', reason: expect.stringContaining('vp run gmail-fetch') }

test('the last fetch is read exactly as it was saved', () => {
  const labelled = { ...lastFetch, label: 'Clients' }
  expect(readLastFetch(writeLastFetch(lastFetch))).toEqual({ outcome: 'read', lastFetch })
  expect(readLastFetch(writeLastFetch(labelled))).toEqual({ outcome: 'read', lastFetch: labelled })
})

test.each([null, '', '[]', '{"threadIds":[]}'])('asks to fetch when the file has "%s"', (text) => {
  expect(readLastFetch(text)).toEqual(askToFetch)
})

test('shows only the threads of the last fetch, in the order of Gmail', () => {
  const stored = ['first', 'gone', 'second'].map((id) => ({
    thread: makeThread(id),
    contentHash: id,
    fetchedAt: lastFetch.fetchedAt,
  }))
  expect(chooseFetchedThreads(lastFetch, stored)).toEqual({
    outcome: 'read',
    threads: [makeThread('second'), makeThread('first')],
  })
})

test('asks to fetch when the database does not have the fetched threads', () => {
  expect(chooseFetchedThreads(lastFetch, [])).toEqual(askToFetch)
})

test('reads the file in which fetched emails were kept before there was a database', () => {
  const mail = { ...lastFetch, threadIds: undefined, threads: [makeThread('first')] }
  expect(readFetchedMail(JSON.stringify(mail))).toMatchObject({ outcome: 'read', mail: { threads: mail.threads } })
  expect(readFetchedMail('{"threads":[]}')).toEqual(askToFetch)
})

test('names the mailbox after its owner and the label', () => {
  expect(nameGmailMailbox(lastFetch)).toBe('Gmail of mia@mail.example')
  expect(nameGmailMailbox({ ...lastFetch, label: 'Clients' })).toBe('Gmail of mia@mail.example, label Clients')
})
