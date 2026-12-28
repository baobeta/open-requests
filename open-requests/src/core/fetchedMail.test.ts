import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import { nameGmailMailbox, readFetchedMail, writeFetchedMail, type FetchedMail } from './fetchedMail.ts'

const owner = { name: 'Mia Berg', address: 'mia@mail.example', isOwn: true }
const { thread } = makeCase('x', 'direct', 'Visit', [
  { day: '2026-11-02', from: inventedPeople.anna, to: [owner], body: 'When is the visit?' },
])
const mail: FetchedMail = {
  fetchedAt: '2026-11-12T09:00:00.000Z',
  ownAddress: 'mia@mail.example',
  query: 'newer_than:30d',
  threads: [thread],
}

test('fetched emails are read exactly as they were saved', () => {
  expect(readFetchedMail(writeFetchedMail(mail))).toEqual({ outcome: 'read', mail })
})

test.each([null, '', '[]', '{"threads":[]}'])('asks to fetch when the file has "%s"', (text) => {
  expect(readFetchedMail(text)).toEqual({ outcome: 'failed', reason: expect.stringContaining('npm run gmail-fetch') })
})

test('names the mailbox after its owner and the label', () => {
  const labelled = { ...mail, label: 'Clients' }
  expect(nameGmailMailbox(mail)).toBe('Gmail of mia@mail.example')
  expect(readFetchedMail(writeFetchedMail(labelled))).toEqual({ outcome: 'read', mail: labelled })
  expect(nameGmailMailbox(labelled)).toBe('Gmail of mia@mail.example, label Clients')
})
