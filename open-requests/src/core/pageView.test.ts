import { describe, expect, test } from 'vitest'
import { inventedPeople, makeCase, type Case } from './case.ts'
import type { PageDrafts } from './pageDrafts.ts'
import { buildPageList, type PageList } from './pageList.ts'
import { changeQuestion, chooseProject, openPage, selectRow, type PageState } from './pageState.ts'
import { viewPage } from './pageView.ts'
import type { FinderAnswer, FoundQuestion, ThreadResult } from './questions.ts'

const { mia, tom, anna, paul } = inventedPeople
const VISIT = 'When is the visit?'
const QUOTED_VISIT = `“${VISIT}”`

const ask = (id: string, subject: string, day: string, from = anna): Case =>
  makeCase(id, 'direct', subject, [
    { day, from, to: [mia], cc: [tom], body: `Hello Mia,\n${VISIT}` },
    { day: '2026-11-19', from: mia, to: [from], body: 'I will check.' },
  ])

const checked = ({ id, thread }: Case, change: Partial<FoundQuestion> = {}): ThreadResult => ({
  thread,
  answer: { outcome: 'checked', found: [{ emailId: `${id}-1`, quote: VISIT, status: 'open', ...change }] },
})

const answeredWith = ({ thread }: Case, answer: FinderAnswer): ThreadResult => ({ thread, answer })

const listOf = (results: ThreadResult[]): PageList =>
  buildPageList(results, {
    finder: { kind: 'rules' },
    mailboxName: 'invented emails',
    projects: [
      { name: 'Solar A', otherNames: [] },
      { name: 'Wind B', otherNames: [] },
    ],
    now: new Date('2026-11-20T09:00:00Z'),
  })

const list = listOf([
  checked(ask('a', 'Solar A', '2026-11-02')),
  checked(ask('b', 'Solar A', '2026-11-11')),
  checked(ask('c', 'Wind B', '2026-11-19', paul)),
  answeredWith(ask('x', 'Lease', '2026-11-10'), { outcome: 'failed', reason: 'refusal' }),
])
const [a = '', b = '', c = ''] = ['a', 'b', 'c'].map((id) => list.items.find(({ threadId }) => threadId === id)?.id)

const fresh = openPage(list, { marks: null, project: null })
const answer = (state: PageState, id: string): PageState => changeQuestion(list, state, id, { kind: 'answered' })
const waitOnTom = (state: PageState, id: string): PageState =>
  changeQuestion(list, state, id, { kind: 'waiting', on: 'Tom Falk' })

describe('the first look', () => {
  test('counts people, questions and the longest wait', () => {
    expect(viewPage(list, fresh)).toMatchObject({
      headline: '2 people are waiting for your answer',
      detail: '3 questions, longest wait 18 days',
    })
  })

  test('says who found the questions, in which emails and on which day', () => {
    expect(viewPage(list, fresh)).toMatchObject({
      finder: { name: 'Word rules' },
      origin: '4 threads of invented emails, as of 20 November',
      today: 'Today, 20 November',
      earliestDay: '18 days ago',
    })
  })

  test('offers every project with the number of open questions', () => {
    expect(viewPage(list, answer(fresh, a)).projectChoices).toEqual([
      { project: null, label: 'All projects (2)' },
      { project: 'Solar A', label: 'Solar A (1)' },
      { project: 'Wind B', label: 'Wind B (1)' },
    ])
  })

  test('offers no choice when there is only one project', () => {
    const single = listOf([checked(ask('a', 'Solar A', '2026-11-02'))])
    expect(viewPage(single, openPage(single, { marks: null, project: null })).projectChoices).toEqual([])
  })

  test('uses the singular for one person and one day', () => {
    expect(viewPage(list, chooseProject(list, fresh, 'Wind B'))).toMatchObject({
      headline: '1 person is waiting for your answer in Wind B',
      detail: '1 question, waiting for 1 day',
    })
  })
})

test('says when the project of a question is not known', () => {
  const unsorted = listOf([checked(ask('a', 'Lease', '2026-11-02'))])
  const [id = ''] = unsorted.items.map((item) => item.id)
  const view = viewPage(unsorted, selectRow(openPage(unsorted, { marks: null, project: 'Unsorted' }), id))
  expect(view.headline).toBe('1 person is waiting for your answer in unsorted emails')
  expect(view.thread?.summary).toBe('Asked by Anna Roth 18 days ago in unsorted emails')
})

describe('the rows', () => {
  test('show who asked, the exact question and the days, with the longest wait as the full line', () => {
    const [solar, wind] = viewPage(list, fresh).groups
    expect(solar).toMatchObject({
      project: 'Solar A',
      rows: [
        { id: a, askedBy: 'Anna Roth', question: QUOTED_VISIT, wait: '18 days', shareOfLongestWait: 1, isLongWait: true },
        { id: b, wait: '9 days', shareOfLongestWait: 0.5, isLongWait: false },
      ],
    })
    expect(wind).toMatchObject({ project: 'Wind B', rows: [{ id: c, wait: '1 day' }] })
  })

  test('keep the length of their line when another question is cleared', () => {
    expect(viewPage(list, answer(fresh, a)).groups[0]?.rows).toMatchObject([{ id: b, shareOfLongestWait: 0.5 }])
  })

  test('a question from today has no line', () => {
    const today = listOf([checked(ask('a', 'Solar A', '2026-11-20'))])
    const view = viewPage(today, openPage(today, { marks: null, project: null }))
    expect(view.detail).toBe('1 question from today')
    expect(view.groups[0]?.rows).toMatchObject([{ wait: 'Today', shareOfLongestWait: 0 }])
  })

  test('questions that wait on someone move to their own group and keep their project', () => {
    const view = viewPage(list, waitOnTom(fresh, a))
    expect(view.waiting).toMatchObject([{ id: a, project: 'Solar A', note: 'Solar A, waiting on Tom Falk' }])
    expect(view.groups[0]?.rows.map(({ id }) => id)).toEqual([b])
    expect(view.detail).toBe('2 questions, longest wait 9 days. 1 waiting on someone')
  })

  test('cleared questions stay available and keep their project', () => {
    const state = changeQuestion(list, answer(fresh, a), c, { kind: 'not-a-question' })
    expect(viewPage(list, state).cleared).toEqual([
      { id: a, askedBy: 'Anna Roth', question: QUOTED_VISIT, note: 'Solar A, answered' },
      { id: c, askedBy: 'Paul Lind', question: QUOTED_VISIT, note: 'Wind B, not a question' },
    ])
  })
})

describe('the thread', () => {
  test('shows every email with the question marked in the right one', () => {
    const { thread } = viewPage(list, selectRow(fresh, a))
    expect(thread).toMatchObject({
      id: a,
      subject: { before: 'Solar A', question: '', after: '' },
      summary: 'Asked by Anna Roth 18 days ago in Solar A',
      warning: null,
    })
    expect(thread?.emails).toMatchObject([
      {
        from: 'Anna Roth',
        address: 'anna@client-a.example',
        recipients: 'To Mia Berg, copied Tom Falk',
        sentOn: 'Monday 2 November 2026',
        isOutside: true,
        body: { before: 'Hello Mia,\n', question: VISIT, after: '' },
      },
      { from: 'Mia Berg', isOutside: false, body: { before: 'I will check.', question: '' } },
    ])
  })

  test('marks a question that is only in the subject line', () => {
    const subject = 'Can you send the yield report for Solar A?'
    const onlyInSubject = listOf([checked(ask('a', subject, '2026-11-02'), { quote: subject })])
    const [id = ''] = onlyInSubject.items.map((item) => item.id)
    const { thread } = viewPage(
      onlyInSubject,
      selectRow(openPage(onlyInSubject, { marks: null, project: null }), id),
    )
    expect(thread?.subject).toEqual({ before: '', question: subject, after: '' })
    expect(thread?.emails[0]?.body.question).toBe('')
  })

  test('marks a question once when the subject repeats it', () => {
    const repeated = listOf([checked(ask('a', VISIT, '2026-11-02'))])
    const [id = ''] = repeated.items.map((item) => item.id)
    const { thread } = viewPage(repeated, selectRow(openPage(repeated, { marks: null, project: null }), id))
    expect(thread?.subject.question).toBe('')
    expect(thread?.emails[0]?.body.question).toBe(VISIT)
  })

  test('says who it waits on', () => {
    const { thread } = viewPage(list, selectRow(waitOnTom(fresh, a), a))
    expect(thread).toMatchObject({
      summary: 'Asked by Anna Roth 18 days ago in Solar A. Waiting on Tom Falk',
      waitsOn: 'Tom Falk',
    })
  })

  test.each([
    ['unclear', { status: 'unclear' as const }, QUOTED_VISIT, 'It is not clear if this was answered.'],
    ['not in the email', { quote: 'Invented words' }, 'Invented words', 'The email does not contain “Invented words”'],
  ])('says why a person must look when the question is %s', (_name, change, question, reason) => {
    const doubtful = listOf([checked(ask('a', 'Solar A', '2026-11-02'), change)])
    const [id = ''] = doubtful.items.map((item) => item.id)
    const view = viewPage(doubtful, selectRow(openPage(doubtful, { marks: null, project: null }), id))
    expect(view.groups[0]?.rows[0]).toMatchObject({ question, note: 'Check this' })
    expect(view.thread?.warning).toEqual({ title: 'Check this', text: expect.stringContaining(reason) })
  })

  test('opens a thread that could not be checked, without a question to clear', () => {
    const view = viewPage(list, selectRow(fresh, 'x'))
    expect(view.notChecked).toEqual([{ id: 'x', subject: 'Lease', reason: 'refusal', isSelected: true }])
    expect(view.thread).toMatchObject({ id: 'x', canBeCleared: false, warning: { title: 'Could not be checked' } })
    expect(view.thread?.warning?.text).toContain('stays on the page')
    expect(view.thread?.emails).toHaveLength(2)
  })
})

test.each([
  ['refusal', 'Reason: refusal.'],
  ['The key is missing.', 'Reason: The key is missing.'],
])('the reason "%s" ends with one full stop', (reason, ending) => {
  const failed = listOf([answeredWith(ask('x', 'Lease', '2026-11-10'), { outcome: 'failed', reason })])
  const view = viewPage(failed, selectRow(openPage(failed, { marks: null, project: null }), 'x'))
  expect(view.thread?.warning?.text.endsWith(`works. ${ending}`)).toBe(true)
})

describe('the notice', () => {
  test('repeats what was done and to which question', () => {
    expect(viewPage(list, answer(fresh, a)).notice).toEqual({ change: 'Answered', question: QUOTED_VISIT })
    expect(viewPage(list, waitOnTom(fresh, a)).notice).toEqual({ change: 'Waiting on Tom Falk', question: QUOTED_VISIT })
    expect(viewPage(list, fresh).notice).toBeNull()
  })

  test('says when a question is back on the list', () => {
    const state = changeQuestion(list, answer(fresh, a), a, null)
    expect(viewPage(list, state).notice).toEqual({ change: 'Back on the list', question: QUOTED_VISIT })
  })
})

describe('nothing left', () => {
  const allDone = [a, b, c].reduce(answer, fresh)

  test('says so, and still points to the thread that was not checked', () => {
    expect(viewPage(list, allDone)).toMatchObject({
      headline: 'Nothing is left to answer, but 1 thread could not be checked',
      detail: '3 questions cleared',
      emptyMessage: null,
      groups: [],
    })
  })

  test('says it only once when every thread was checked', () => {
    const single = listOf([checked(ask('a', 'Solar A', '2026-11-02'))])
    const [id = ''] = single.items.map((item) => item.id)
    const state = changeQuestion(single, openPage(single, { marks: null, project: null }), id, { kind: 'answered' })
    expect(viewPage(single, state)).toMatchObject({
      headline: 'Nothing is left to answer',
      detail: '1 question cleared',
      emptyMessage: null,
    })
  })

  test('mentions the questions that wait on someone', () => {
    const state = waitOnTom([b, c].reduce(answer, fresh), a)
    expect(viewPage(list, state).detail).toBe('2 questions cleared. 1 waiting on someone')
  })

  test('counts the waiting questions on their own when nothing else is left to count', () => {
    const state = chooseProject(list, waitOnTom(fresh, c), 'Wind B')
    expect(viewPage(list, state).detail).toBe('1 question is waiting on someone')
    const bothWaiting = chooseProject(list, [a, b].reduce(waitOnTom, fresh), 'Solar A')
    expect(viewPage(list, bothWaiting).detail).toBe('2 questions are waiting on someone')
  })

  test('does not blame the chosen project for a thread that was not checked', () => {
    const view = viewPage(list, chooseProject(list, answer(fresh, c), 'Wind B'))
    expect(view.headline).toBe('Nothing is left to answer in Wind B')
    expect(view.notChecked).toHaveLength(1)
  })

  test('points to the other projects when only this one is done', () => {
    const state = chooseProject(list, answer(fresh, c), 'Wind B')
    expect(viewPage(list, state)).toMatchObject({
      headline: 'Nothing is left to answer in Wind B',
      emptyMessage: 'Other projects still have 2 questions.',
      canShowAllProjects: true,
    })
  })

  test('says when no question was found', () => {
    const empty = listOf([answeredWith(ask('a', 'Solar A', '2026-11-02'), { outcome: 'checked', found: [] })])
    expect(viewPage(empty, openPage(empty, { marks: null, project: null }))).toMatchObject({
      headline: 'Nothing is left to answer',
      detail: '',
      emptyMessage: 'No open questions were found in 1 checked thread.',
    })
  })

  test('does not count a thread that failed as checked', () => {
    const partly = listOf([
      answeredWith(ask('a', 'Solar A', '2026-11-02'), { outcome: 'checked', found: [] }),
      answeredWith(ask('b', 'Solar A', '2026-11-03'), { outcome: 'failed', reason: 'refusal' }),
    ])
    expect(viewPage(partly, openPage(partly, { marks: null, project: null }))).toMatchObject({
      headline: 'Nothing is left to answer, but 1 thread could not be checked',
      emptyMessage: 'No open questions were found in 1 checked thread.',
    })
  })

  test('does not call the mailbox empty when no thread could be checked', () => {
    const broken = listOf([answeredWith(ask('a', 'Solar A', '2026-11-02'), { outcome: 'failed', reason: 'no key' })])
    expect(viewPage(broken, openPage(broken, { marks: null, project: null }))).toMatchObject({
      headline: 'The emails could not be checked',
      emptyMessage: 'Not one thread could be checked, so there may be open questions. The reasons are below.',
    })
  })
})

describe('the drafts', () => {
  const drafts: PageDrafts = {
    outcome: 'read',
    drafts: [{ requestId: a, nextStep: 'person', messages: [], sources: [], reason: 'It needs a promise' }],
    unlistedCount: 0,
  }

  test('a question with a draft gets a sign in the list and shows the draft in its thread', () => {
    const view = viewPage(list, selectRow(fresh, a), drafts)
    expect(view.groups[0]?.rows).toMatchObject([{ id: a, draftSign: 'You decide' }, { id: b, draftSign: null }])
    expect(view.thread?.draft).toMatchObject({ nextStep: 'You decide', reason: 'It needs a promise.' })
    expect(viewPage(list, selectRow(fresh, b), drafts).thread?.draft).toBeNull()
  })

  test('a question that waits on someone keeps its draft', () => {
    const view = viewPage(list, selectRow(waitOnTom(fresh, a), a), drafts)
    expect(view.waiting).toMatchObject([{ id: a, draftSign: 'You decide' }])
    expect(view.thread?.draft).not.toBeNull()
  })

  test('the list is complete when the drafts cannot be read', () => {
    const view = viewPage(list, fresh, { outcome: 'broken', reason: 'Not a list' })
    const { draftsNote, ...rest } = view
    expect(draftsNote?.title).toBe('The drafts could not be read')
    expect(rest).toEqual({ ...viewPage(list, fresh, { outcome: 'read', drafts: [], unlistedCount: 0 }), draftsNote: undefined })
  })

  test('there is no hint about drafts when there is no question', () => {
    const empty = listOf([answeredWith(ask('a', 'Solar A', '2026-11-02'), { outcome: 'checked', found: [] })])
    const view = viewPage(empty, openPage(empty, { marks: null, project: null }), { outcome: 'read', drafts: [], unlistedCount: 0 })
    expect(view.draftsNote).toBeNull()
  })
})
