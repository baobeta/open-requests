import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import { writeFetchedMail } from '@open-requests/core/fetchedMail'
import { checkMailbox } from './checkMailbox.ts'
import { openMailbox } from './fetchedMailbox.ts'
import { writeMailFile } from '@open-requests/files/mailFiles'
import { inventedMailbox } from './mailbox.ts'

const owner = { name: 'Mia Berg', address: 'mia@mail.example', isOwn: true }
const question = { day: '2026-11-02', from: inventedPeople.anna, to: [owner], body: 'When is the visit?' }
const answer = { day: '2026-11-03', from: owner, to: [inventedPeople.anna], body: 'On Monday.' }
const threads = [
  makeCase('open', 'direct', 'Visit', [question]).thread,
  makeCase('answered', 'answered', 'Visit', [question, answer]).thread,
]

let directory = ''
let threadsFile = ''

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'open-requests-fetched-'))
  threadsFile = join(directory, 'threads.json')
})

afterEach(() => rm(directory, { recursive: true, force: true }))

test('shows the open questions of the fetched emails, without projects or prepared material', async () => {
  const mail = { fetchedAt: '2026-11-12T09:00:00.000Z', ownAddress: owner.address, query: 'newer_than:30d', threads }
  await writeMailFile(threadsFile, writeFetchedMail(mail))
  const before = Date.now()
  const opened = await openMailbox('fetched', threadsFile)
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  const { mailbox } = opened
  expect(mailbox).toMatchObject({ name: 'Gmail of mia@mail.example', projects: [], files: [], contacts: [], roles: [] })
  expect(mailbox.readNow().getTime()).toBeGreaterThanOrEqual(before)
  const list = await checkMailbox(mailbox, 'rules', () => {})
  expect(list.isOwnMail).toBe(true)
  expect(list.items).toMatchObject([{ threadId: 'open', quote: 'When is the visit?', project: 'Unsorted' }])
})

test('asks to fetch first when there are no fetched emails', async () => {
  expect(await openMailbox('fetched', threadsFile)).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('npm run gmail-fetch'),
  })
})

test('the invented emails need no file', async () => {
  expect(await openMailbox('invented', threadsFile)).toEqual({ outcome: 'opened', mailbox: inventedMailbox })
})
