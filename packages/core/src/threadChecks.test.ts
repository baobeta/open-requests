import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import { LONGEST_CONVERSATION_IN_BYTES } from './claudePrompt.ts'
import { markColleagues } from './colleagues.ts'
import type { Thread } from './mail.ts'
import {
  chooseThreadsToCheck,
  chooseThreadsToSave,
  describeReusedChecks,
  describeUnsavedChecks,
  listHashedText,
  mustStore,
  nameStoredFinder,
  readCheckRows,
  readThreadRows,
  sortLikeThreads,
  THREAD_FORMAT_VERSION,
  THREAD_NOT_CHECKED,
  type StoredCheck,
} from './threadChecks.ts'

const { mia, anna } = inventedPeople
const FINDER = 'claude-invented@3'
const CHECKED_AT = '2026-11-12T09:00:00.000Z'
const NOW = new Date('2026-11-12T23:59:00.000Z')
const NEXT_DAY = new Date('2026-11-13T00:00:00.000Z')

const question = { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' }
const reply = { day: '2026-11-03', from: mia, to: [anna], body: 'On Monday.' }
const { thread } = makeCase('a', 'direct', 'Visit', [question])
const { thread: threadWithReply } = makeCase('a', 'direct', 'Visit', [question, reply])
const { thread: otherThread } = makeCase('b', 'direct', 'Fence', [question])

const hashed = (wanted: Thread) => ({ thread: wanted, contentHash: listHashedText(wanted) })
const result = {
  outcome: 'checked' as const,
  found: [{ emailId: 'a-1', quote: 'When is the visit?', status: 'open' as const }],
}
const check: StoredCheck = {
  threadId: 'a',
  finder: FINDER,
  contentHash: listHashedText(thread),
  result,
  checkedAt: CHECKED_AT,
}

test('a new thread is checked, and an unchanged one uses its stored result', () => {
  expect(chooseThreadsToCheck([hashed(thread), hashed(otherThread)], [check], FINDER, NOW)).toEqual({
    toCheck: [otherThread],
    known: [{ thread, answer: result }],
  })
})

test('a thread with a new email is checked again', () => {
  expect(chooseThreadsToCheck([hashed(threadWithReply)], [check], FINDER, NOW)).toEqual({
    toCheck: [threadWithReply],
    known: [],
  })
})

test.each(['claude-invented@4', 'claude-other@3'])('a result of another finder is not used for %s', (finder) => {
  expect(chooseThreadsToCheck([hashed(thread)], [check], finder, NOW)).toEqual({ toCheck: [thread], known: [] })
})

const paidFailure = {
  outcome: 'failed' as const,
  reason: 'Claude sent an answer in the wrong format',
  isPaid: true as const,
}

test('a failed answer that was paid is shown and not paid again on the same day', () => {
  const failedCheck = { ...check, result: paidFailure }
  const choose = (wanted: Thread, now: Date) => chooseThreadsToCheck([hashed(wanted)], [failedCheck], FINDER, now)
  expect(choose(thread, NOW)).toEqual({ toCheck: [], known: [{ thread, answer: paidFailure }] })
  expect(choose(thread, NEXT_DAY)).toEqual({ toCheck: [thread], known: [] })
  expect(choose(threadWithReply, NOW)).toEqual({ toCheck: [threadWithReply], known: [] })
})

const refusal = { outcome: 'failed' as const, reason: 'Claude refused this conversation', isRefused: true as const }
const noAnswer = { outcome: 'failed' as const, reason: 'Claude did not answer', isOutcomeUnknown: true as const }

test.each([
  ['Claude refused', refusal],
  ['Claude did not answer, so that it is perhaps paid,', noAnswer],
])('a conversation that %s is not sent again on the same day', (_name, failure) => {
  const choose = (wanted: Thread, now: Date) =>
    chooseThreadsToCheck([hashed(wanted)], [{ ...check, result: failure }], FINDER, now)
  expect(choose(thread, NOW)).toEqual({ toCheck: [], known: [{ thread, answer: failure }] })
  expect(choose(thread, NEXT_DAY)).toEqual({ toCheck: [thread], known: [] })
  expect(choose(threadWithReply, NOW)).toEqual({ toCheck: [threadWithReply], known: [] })
})

test('a conversation that is too long is not looked at again until it or the longest size changes', () => {
  const tooLong = (bytes: number) => ({ outcome: 'failed' as const, reason: 'Too long', wasLongerThanBytes: bytes })
  const choose = (wanted: Thread, bytes: number) =>
    chooseThreadsToCheck([hashed(wanted)], [{ ...check, result: tooLong(bytes) }], FINDER, NEXT_DAY).toCheck
  expect(choose(thread, LONGEST_CONVERSATION_IN_BYTES)).toEqual([])
  expect(choose(threadWithReply, LONGEST_CONVERSATION_IN_BYTES)).toEqual([threadWithReply])
  expect(choose(thread, LONGEST_CONVERSATION_IN_BYTES - 1)).toEqual([thread])
})

test('only answers that would come again are stored', () => {
  expect(mustStore(result)).toBe(true)
  expect(mustStore(paidFailure)).toBe(true)
  expect(mustStore(refusal)).toBe(true)
  expect(mustStore(noAnswer)).toBe(true)
  expect(mustStore({ outcome: 'failed', reason: 'Too long', wasLongerThanBytes: 5 })).toBe(true)
  expect(mustStore(THREAD_NOT_CHECKED)).toBe(false)
})

test('a good answer is never paid again, also not on a later day', () => {
  expect(chooseThreadsToCheck([hashed(thread)], [check], FINDER, NEXT_DAY).toCheck).toEqual([])
})

const [email] = thread.emails
if (!email) throw new Error('The thread has no email')

test.each([
  ['the sender', { from: { ...anna, name: 'Anna R.' } }],
  ['the side of the sender', { from: { ...anna, isOwn: true } }],
  ['the receivers', { to: [mia, anna] }],
  ['the copies', { cc: [anna] }],
  ['the time', { sentAt: '2026-11-02T10:00:00Z' }],
  ['the subject', { subject: 'Visit 2' }],
  ['the text', { body: 'When is the visit? ' }],
  ['the id of the email', { id: 'a-9' }],
])('a thread counts as changed when %s changed', (_name, change) => {
  expect(listHashedText({ ...thread, emails: [{ ...email, ...change }] })).not.toBe(listHashedText(thread))
})

test('the order of the emails counts, the order of their parts does not', () => {
  const [first, second] = threadWithReply.emails
  if (!first || !second) throw new Error('The thread has no reply')
  expect(listHashedText({ ...threadWithReply, emails: [second, first] })).not.toBe(listHashedText(threadWithReply))
  const reversed = Object.fromEntries(Object.entries(email).toReversed()) as typeof email
  expect(listHashedText({ emails: [reversed], id: 'a' })).toBe(listHashedText(thread))
  const withoutOwnSign = { ...email, from: { ...email.from, isOwn: false } }
  expect(listHashedText({ ...thread, emails: [withoutOwnSign] })).toBe(listHashedText(thread))
})

test('a change of who counts as a colleague does not make a stored thread or its result old', () => {
  const nobodyMarked = markColleagues([threadWithReply], null)
  const everybodyMarked = markColleagues([threadWithReply], 'client-a.example')
  expect(everybodyMarked).not.toEqual(nobodyMarked)
  expect(everybodyMarked.map(listHashedText)).toEqual(nobodyMarked.map(listHashedText))
})

test('results come back in the order of the threads', () => {
  const results = [
    { thread, answer: result },
    { thread: otherThread, answer: result },
  ]
  expect(sortLikeThreads(results, [otherThread, thread])).toEqual(results.toReversed())
})

test('only results that cost money are stored, under the model and the version of its instructions', () => {
  expect(nameStoredFinder({ kind: 'claude', model: 'claude-haiku-5-5' })).toMatch(/^claude-haiku-5-5@\d+$/)
  expect(nameStoredFinder({ kind: 'rules' })).toBeNull()
  expect(nameStoredFinder({ kind: 'prepared' })).toBeNull()
})

test('says how many results are used again, and how many could not be saved', () => {
  expect(describeReusedChecks(12, 1)).toBe('Checked before and not changed: 12 threads. To check now: 1 thread')
  expect(describeUnsavedChecks(2, 'The database could not be opened (EACCES)')).toBe(
    '2 results could not be saved and must be paid again at the next start. The database could not be opened (EACCES)',
  )
})

test('reads threads and results from the rows of the database', () => {
  const time = new Date(CHECKED_AT)
  expect(readThreadRows([{ thread, contentHash: 'x', fetchedAt: time }])).toEqual([
    { thread, contentHash: 'x', fetchedAt: CHECKED_AT },
  ])
  expect(readCheckRows([{ ...check, checkedAt: time }])).toEqual([check])
  const tooLong = { outcome: 'failed' as const, reason: 'Long', wasLongerThanBytes: 5 }
  for (const failure of [paidFailure, refusal, noAnswer, tooLong]) {
    const failedCheck = { ...check, result: failure }
    expect(readCheckRows([{ ...failedCheck, checkedAt: time }])).toEqual([failedCheck])
  }
})

test('a broken row counts as missing and does not hide the others', () => {
  const time = new Date(CHECKED_AT)
  const row = { thread, contentHash: 'x', fetchedAt: time }
  expect(readThreadRows([{ ...row, thread: { id: 'b' } }, row])).toMatchObject([{ thread: { id: 'a' } }])
  const checkRow = { ...check, checkedAt: time }
  expect(readCheckRows([{ ...checkRow, threadId: 'b', result: { outcome: 'failed' } }, checkRow])).toEqual([check])
})

test('only new, changed and unreadable threads are saved again', () => {
  const fetchedAt = new Date(CHECKED_AT)
  const rows = [
    { thread, contentHash: hashed(thread).contentHash, fetchedAt },
    { thread: { id: 'b' }, contentHash: hashed(otherThread).contentHash, fetchedAt },
  ]
  expect(chooseThreadsToSave([hashed(thread), hashed(otherThread)], rows)).toEqual([hashed(otherThread)])
  expect(chooseThreadsToSave([hashed(threadWithReply)], rows)).toEqual([hashed(threadWithReply)])
  expect(chooseThreadsToSave([hashed(thread)], [])).toEqual([hashed(thread)])
})

test('a new form of the stored threads counts as a change, so every thread is written again', () => {
  expect(listHashedText(thread)).toMatch(new RegExp(`^\\[${THREAD_FORMAT_VERSION},`))
})
