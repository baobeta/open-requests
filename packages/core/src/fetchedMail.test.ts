import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import { chooseFetchedThreads, nameGmailMailbox } from './fetchedMail.ts'

const owner = { name: 'Mia Berg', address: 'mia@mail.example', isOwn: true }
const makeThread = (id: string) =>
  makeCase(id, 'direct', 'Visit', [
    { day: '2026-11-02', from: inventedPeople.anna, to: [owner], body: 'When is the visit?' },
  ]).thread
const lastFetch = { threadIds: ['second', 'first'] }

test('shows only the conversations of the last fetch, in the order of Gmail', () => {
  const stored = ['first', 'gone', 'second'].map((id) => ({
    thread: makeThread(id),
    contentHash: id,
    fetchedAt: '2026-11-12T09:00:00.000Z',
  }))
  expect(chooseFetchedThreads(lastFetch, stored)).toEqual({
    outcome: 'read',
    threads: [makeThread('second'), makeThread('first')],
  })
})

test('asks to fetch again when the database does not have the fetched threads', () => {
  expect(chooseFetchedThreads(lastFetch, [])).toEqual({
    outcome: 'failed',
    mustFetchAgain: true,
    reason: expect.stringContaining('Check for new email'),
  })
})

test('names the mailbox after its owner and the label', () => {
  expect(nameGmailMailbox({ ownAddress: 'mia@mail.example', label: 'Clients' })).toBe(
    'Gmail of mia@mail.example, label Clients',
  )
})
