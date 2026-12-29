import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import { buildPageList, hasQuestion, readPageList, type ListSettings } from './pageList.ts'
import type { ThreadResult } from './questions.ts'

const { mia, tom, anna } = inventedPeople
const { thread } = makeCase('open', 'direct', 'Solar A', [
  { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' },
])
const failing = { ...thread, id: 'failing' }
const quiet = { ...thread, id: 'quiet' }

const results: ThreadResult[] = [
  {
    thread,
    answer: { outcome: 'checked', found: [{ emailId: 'open-1', quote: 'When is the visit?', status: 'open' }] },
  },
  { thread: failing, answer: { outcome: 'failed', reason: 'refusal' } },
  { thread: quiet, answer: { outcome: 'checked', found: [] } },
]

const list = buildPageList(results, {
  finder: { kind: 'rules' },
  mailboxName: 'Invented emails',
  projects: [{ name: 'Solar A', otherNames: [] }],
  now: new Date('2026-11-12T09:00:00Z'),
})

test('names the finder, the mailbox and the day', () => {
  expect(list).toMatchObject({
    finder: { name: 'Word rules' },
    mailboxName: 'Invented emails',
    checkedAt: '2026-11-12T09:00:00.000Z',
    threadCount: 3,
  })
})

test('sends only the threads a person may need to read', () => {
  expect(list.items).toHaveLength(1)
  expect(list.notChecked).toHaveLength(1)
  expect(list.threads.map(({ id }) => id)).toEqual(['open', 'failing'])
})

test('the page reads the list exactly as it was sent', () => {
  expect(readPageList(JSON.stringify(list))).toEqual(list)
})

test('the page still knows which person owns the mailbox, and who is a colleague', () => {
  const owner = { name: 'Mia Berg', address: 'mia@mail.example', isOwn: true }
  const { thread: ownThread } = makeCase('own', 'direct', 'Visit', [
    { day: '2026-11-02', from: anna, to: [owner], cc: [tom], body: 'When is the visit?' },
  ])
  const answer: ThreadResult['answer'] = { outcome: 'failed', reason: 'refusal' }
  const settings = {
    finder: { kind: 'rules' },
    mailboxName: 'Gmail',
    projects: [],
    now: new Date(0),
  } satisfies ListSettings
  const ownMail = {
    label: 'Clients',
    fetchedAt: '2026-11-12T09:00:00.000Z',
    leftOutCount: 2,
    withoutTextCount: 1,
    keepEmailsDays: 90,
  }
  const sent = JSON.stringify(buildPageList([{ thread: ownThread, answer }], { ...settings, ownMail }))
  expect(readPageList(sent)?.ownMail).toEqual(ownMail)
  expect(readPageList(sent)?.threads[0]?.emails[0]).toMatchObject({ to: [owner], cc: [{ ...tom, isColleague: true }] })
})

test.each(['', '{}', '<html></html>'])('the page refuses an answer that is not a list: "%s"', (text) => {
  expect(readPageList(text)).toBeNull()
})

test('knows which questions are in the list', () => {
  const [item] = list.items
  if (!item) throw new Error('No question in the list')
  expect(hasQuestion(list, item.id)).toBe(true)
  expect(hasQuestion(list, 'invented question')).toBe(false)
  expect(hasQuestion({ ...list, items: [{ ...item, id: 'when\ud800?' }] }, 'when\ufffd?')).toBe(true)
})

test('also knows the conversations that could not be checked, so a person can mark them as read', () => {
  const [unchecked] = list.notChecked
  if (!unchecked) throw new Error('Every conversation was checked')
  expect(hasQuestion(list, unchecked.id)).toBe(true)
})
