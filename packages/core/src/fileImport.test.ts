import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import type { Draft } from './draft.ts'
import { chooseMailToImport, describeImport, readFilesToImport } from './fileImport.ts'
import { writeLastFetch, type FetchedMail } from './fetchedMail.ts'

const { mia, anna } = inventedPeople
const question = { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' }
const { thread } = makeCase('first', 'direct', 'Visit', [question])
const draft: Draft = { requestId: 'a', nextStep: 'person', messages: [], sources: [], reason: 'It needs a decision' }
const mail: FetchedMail = {
  fetchedAt: '2026-11-12T09:00:00.000Z',
  ownAddress: 'mia@mail.example',
  query: 'newer_than:30d',
  threads: [thread],
}
const lastFetch = { ...mail, threads: undefined, threadIds: ['first'] }

test('reads the drafts and the emails of the old files', () => {
  expect(readFilesToImport(JSON.stringify([draft]), JSON.stringify(mail))).toEqual({
    outcome: 'read',
    drafts: [draft],
    mail,
  })
})

test('a file that is not there is not an error', () => {
  expect(readFilesToImport(null, null)).toEqual({ outcome: 'read', drafts: null, mail: null })
})

test('says which file is broken, and imports nothing', () => {
  const words = (file: string) => ({ outcome: 'failed', reason: expect.stringContaining(`${file} cannot be read`) })
  expect(readFilesToImport('{', JSON.stringify(mail))).toEqual(words('data/drafts/drafts.json'))
  expect(readFilesToImport(JSON.stringify([draft]), '{')).toEqual(words('data/mail/threads.json'))
})

test('emails of an old file never replace those of a newer fetch', () => {
  const newer = { ...lastFetch, fetchedAt: '2026-11-13T09:00:00.000Z' }
  expect(chooseMailToImport(mail, writeLastFetch(newer), [])).toEqual({ outcome: 'newer-is-there' })
  for (const text of [null, 'broken', writeLastFetch(lastFetch)])
    expect(chooseMailToImport(mail, text, [])).toEqual({
      outcome: 'chosen',
      lastFetch: { ...lastFetch },
      threads: [thread],
    })
})

test('a thread that was stored after the old file was written keeps its newer emails, and is still shown', () => {
  const store = (fetchedAt: string) => [{ thread, contentHash: 'some-hash', fetchedAt }]
  const stored = store('2026-11-12T09:00:00.001Z')
  expect(chooseMailToImport(mail, null, stored)).toEqual({ outcome: 'chosen', lastFetch, threads: [] })
  for (const fetchedAt of [mail.fetchedAt, '2026-11-11T09:00:00.000Z'])
    expect(chooseMailToImport(mail, null, store(fetchedAt))).toMatchObject({ threads: [thread] })
})

test('reports counts only', () => {
  expect(
    describeImport({
      drafts: { outcome: 'imported', newCount: 18, knownCount: 0 },
      threads: { outcome: 'imported', newCount: 0, knownCount: 1 },
    }),
  ).toBe('Drafts: 18 imported, 0 already in the database.\nThreads: 0 imported, 1 already in the database.')
  expect(describeImport({ drafts: { outcome: 'no-file' }, threads: { outcome: 'no-file' } })).toBe(
    'Drafts: nothing to import, because data/drafts/drafts.json does not exist.\nThreads: nothing to import, because data/mail/threads.json does not exist.',
  )
  expect(
    describeImport({ drafts: { outcome: 'no-file' }, threads: { outcome: 'newer-is-there' } }).split('\n')[1],
  ).toBe('Threads: nothing imported, because a later fetch is already in the database.')
})
