import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase, type Case } from './case.ts'
import { buildList, matchProject, UNSORTED, type Project } from './list.ts'
import type { FoundQuestion, ThreadResult } from './questions.ts'

const { mia, anna, paul } = inventedPeople
const projects: Project[] = [
  { name: 'Solar A', otherNames: ['Factory roof'] },
  { name: 'Wind B', otherNames: [] },
]
const now = new Date('2026-11-12T09:00:00Z')
const VISIT = 'When is the visit?'

const ask = (id: string, subject: string, day: string, from = anna): Case =>
  makeCase(id, 'direct', subject, [{ day, from, to: [mia], body: VISIT }])

const checked = ({ id, thread }: Case, change: Partial<FoundQuestion> = {}): ThreadResult => ({
  thread,
  answer: { outcome: 'checked', found: [{ emailId: `${id}-1`, quote: VISIT, status: 'open', ...change }] },
})

test.each([
  ['its name', 'Solar A visit', 'Solar A'],
  ['another name used for it', 'FACTORY ROOF visit', 'Solar A'],
  ['no known name', 'Visit', UNSORTED],
  ['a word that only starts like a name', 'Solar array visit', UNSORTED],
  ['two projects at once', 'Solar A and Wind B', UNSORTED],
])('sorts a thread with %s', (_name, subject, project) => {
  expect(matchProject(ask('x', subject, '2026-11-02').thread, projects)).toBe(project)
})

test('shows who asked and how long they have waited, longest first within a project', () => {
  const results = [
    checked(ask('a', 'Wind B', '2026-11-09', paul)),
    checked(ask('b', 'Solar A', '2026-11-10')),
    checked(ask('c', 'Solar A', '2026-11-02')),
  ]
  const { items } = buildList(results, projects, now)
  expect(items.map(({ project, askedBy, daysWaiting }) => [project, askedBy, daysWaiting])).toEqual([
    ['Solar A', 'Anna Roth', 10],
    ['Solar A', 'Anna Roth', 2],
    ['Wind B', 'Paul Lind', 3],
  ])
})

test('shows Solar 2 before Solar 10', () => {
  const numbered = ['Solar 10', 'Solar 2'].map((name) => ({ name, otherNames: [] }))
  const results = numbered.map(({ name }, index) => checked(ask(`n${index}`, name, '2026-11-10')))
  expect(buildList(results, numbered, now).items.map(({ project }) => project)).toEqual(['Solar 2', 'Solar 10'])
})

test('leaves out answered questions and marks doubtful ones', () => {
  const results = [
    checked(ask('a', 'Solar A', '2026-11-10'), { status: 'answered' }),
    checked(ask('b', 'Solar A', '2026-11-10'), { quote: 'Something nobody wrote' }),
  ]
  expect(buildList(results, projects, now).items).toMatchObject([
    { quote: 'Something nobody wrote', needsPersonToCheck: true },
  ])
})

test('reports a thread that could not be checked', () => {
  const failed: ThreadResult = {
    thread: ask('a', 'Solar A', '2026-11-10').thread,
    answer: { outcome: 'failed', reason: 'refusal' },
  }
  const list = buildList([failed, checked(ask('b', 'Wind B', '2026-11-10'))], projects, now)
  expect(list.notChecked).toEqual([{ id: expect.any(String), threadId: 'a', subject: 'Solar A', reason: 'refusal' }])
  expect(list.items).toHaveLength(1)
})

test('a new email makes a conversation that could not be checked a new one to read', () => {
  const { thread } = ask('a', 'Solar A', '2026-11-10')
  const [email] = thread.emails
  if (!email) throw new Error('No email')
  const longer = { ...thread, emails: [email, { ...email, id: 'a-2' }] }
  const idOf = (read: ThreadResult['thread']) =>
    buildList([{ thread: read, answer: { outcome: 'failed', reason: 'refusal' } }], projects, now).notChecked[0]?.id
  expect(idOf(thread)).toBe(idOf({ ...thread }))
  expect(idOf(longer)).not.toBe(idOf(thread))
})

test('links each question to its thread and email', () => {
  const { items } = buildList([checked(ask('a', 'Solar A', '2026-11-10'))], projects, now)
  expect(items).toMatchObject([{ threadId: 'a', emailId: 'a-1' }])
})

test('gives a question the same id when only spaces and capitals differ', () => {
  const [first, second] = [VISIT, ' when is  the VISIT? '].map(
    (quote) => buildList([checked(ask('a', 'Solar A', '2026-11-10'), { quote })], projects, now).items[0]?.id,
  )
  expect(first).toBeDefined()
  expect(second).toBe(first)
})

test('lists a question once when the finder returns it twice', () => {
  const { thread, answer } = checked(ask('a', 'Solar A', '2026-11-10'))
  const found = answer.outcome === 'checked' ? [...answer.found, ...answer.found] : []
  expect(buildList([{ thread, answer: { outcome: 'checked', found } }], projects, now).items).toHaveLength(1)
})

test('tells apart an unclear question and words that are not in the email', () => {
  const thread = ask('a', 'Solar A', '2026-11-10')
  const list = buildList(
    [checked(thread, { status: 'unclear' }), checked(thread, { quote: 'Something nobody wrote' })],
    projects,
    now,
  )
  expect(list.items).toMatchObject([
    { needsPersonToCheck: true, isConfirmed: true },
    { needsPersonToCheck: true, isConfirmed: false },
  ])
})
