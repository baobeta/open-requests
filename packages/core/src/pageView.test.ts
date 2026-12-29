import { describe, expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase, type Case } from './case.ts'
import type { Mark } from './marks.ts'
import type { PageDraft, PageDrafts } from './pageDrafts.ts'
import { buildPageList, type PageList } from './pageList.ts'
import { adoptLoadedMarks } from './pageMarks.ts'
import {
  adoptList,
  adoptMarks,
  changeQuestion,
  chooseProject,
  chooseStep,
  chooseView,
  goTo,
  openPage,
  savePerson,
  searchFor,
  selectRow,
  startNaming,
  takeAction,
  undoLastChange,
  type PageState,
  type SavedChoices,
  type ViewName,
} from './pageState.ts'
import { describeListProblem, viewPage, type PageMaterial } from './pageView.ts'
import type { FinderAnswer, FoundQuestion, ThreadResult } from './questions.ts'

const { mia, tom, anna, paul } = inventedPeople
const VISIT = 'When is the visit?'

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
    finder: { kind: 'prepared' },
    mailboxName: 'invented emails',
    projects: [
      { name: 'Solar A', otherNames: [] },
      { name: 'Wind B', otherNames: [] },
    ],
    now: new Date('2026-11-20T09:00:00Z'),
  })

const NOW = new Date('2026-12-05T09:00:00Z')
const noDrafts: PageDrafts = { outcome: 'read', drafts: [], unlistedCount: 0 }
const materialOf = (list: PageList, drafts = noDrafts): PageMaterial => ({
  list,
  drafts,
  isWide: true,
  now: NOW,
  timeZone: 'UTC',
})
const nothingSaved: SavedChoices = { marks: { outcome: 'read', marks: {} }, marksInBrowser: null, project: null }
const open = (material: PageMaterial): PageState => openPage(material, nothingSaved)

const list = listOf([
  checked(ask('b', 'Solar A', '2026-11-11')),
  checked(ask('c', 'Wind B', '2026-11-19', paul)),
  checked(ask('a', 'Solar A', '2026-11-02')),
  answeredWith(ask('x', 'Lease', '2026-11-10'), { outcome: 'failed', reason: 'refusal' }),
])
const x = list.notChecked[0]?.id ?? ''
const [a = '', b = '', c = ''] = ['a', 'b', 'c'].map((id) => list.items.find(({ threadId }) => threadId === id)?.id)

const plain = materialOf(list)
const fresh = open(plain)

const askJoris: PageDraft = {
  requestId: a,
  nextStep: 'ask',
  messages: [
    {
      name: 'Anna Roth',
      address: 'anna@client-a.example',
      copyTo: null,
      wish: null,
      isAnswer: true,
      text: 'Hello Anna',
    },
    {
      name: 'Joris Maas',
      address: 'joris@pipe-planning.example',
      copyTo: null,
      wish: null,
      isAnswer: false,
      text: 'Hello Joris',
    },
  ],
  sources: [],
  reason: 'Joris Maas plans the visit',
}
const replyToAnna: PageDraft = { ...askJoris, requestId: b, nextStep: 'reply', messages: askJoris.messages.slice(0, 1) }
const prepared = materialOf(list, {
  outcome: 'read',
  drafts: [askJoris, replyToAnna],
  unlistedCount: 0,
  roles: [
    { address: 'anna@client-a.example', role: 'client' },
    { address: 'joris@pipe-planning.example', role: 'outside partner' },
  ],
})

const answer = (state: PageState, id: string): PageState => changeQuestion(plain, state, id, { kind: 'answered' })
const waitOnTom = (state: PageState, id: string): PageState =>
  changeQuestion(plain, state, id, { kind: 'waiting', on: 'Tom Falk' })
const readUnchecked = takeAction(plain, chooseView(plain, fresh, 'not-checked'), {
  kind: 'mark',
  mark: { kind: 'no-reply-needed' },
})
const rowIds = (state: PageState): string[] => viewPage(plain, state).rows.map(({ id }) => id)

describe('the rail', () => {
  test('shows the views with their counts', () => {
    const state = waitOnTom(answer(fresh, c), b)
    expect(viewPage(plain, state).views).toEqual([
      { view: 'open', label: 'Open', count: 1, isSelected: true },
      { view: 'waiting', label: 'Waiting on someone', count: 1, isSelected: false },
      { view: 'cleared', label: 'Cleared', count: 1, isSelected: false },
      { view: 'not-checked', label: 'Could not be checked', count: 1, isSelected: false },
    ])
  })

  test('counts only the chosen project, so the count is what the person finds there', () => {
    const state = chooseProject(plain, waitOnTom(fresh, c), 'Solar A')
    expect(viewPage(plain, state).views.map(({ count }) => count)).toEqual([2, 0, 0, 1])
  })

  test('has no view for unchecked threads when every thread was checked', () => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'))]))
    expect(viewPage(material, open(material)).views.map(({ view }) => view)).toEqual(['open', 'waiting', 'cleared'])
  })

  test('shows every project with its open questions', () => {
    const state = chooseProject(plain, answer(fresh, a), 'Wind B')
    expect(viewPage(plain, state).projects).toEqual([
      { project: null, label: 'All projects', count: 2, isSelected: false },
      { project: 'Solar A', label: 'Solar A', count: 1, isSelected: false },
      { project: 'Wind B', label: 'Wind B', count: 1, isSelected: true },
    ])
  })

  test('counts the questions of every project in the chosen view, and the open ones beside unchecked emails', () => {
    const state = waitOnTom(answer(answer(fresh, a), c), b)
    const countsIn = (view: ViewName) =>
      viewPage(plain, chooseView(plain, state, view)).projects.map(({ count }) => count)
    expect(countsIn('cleared')).toEqual([2, 1, 1])
    expect(countsIn('waiting')).toEqual([1, 1, 0])
    expect(countsIn('not-checked')).toEqual(countsIn('open'))
  })

  test('puts the questions without a known project last', () => {
    const material = materialOf(
      listOf([checked(ask('a', 'Lease', '2026-11-02')), checked(ask('b', 'Wind B', '2026-11-03'))]),
    )
    expect(viewPage(material, open(material)).projects.map(({ label }) => label)).toEqual([
      'All projects',
      'Wind B',
      'Unsorted',
    ])
  })

  test('offers no choice when there is only one project', () => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'))]))
    expect(viewPage(material, open(material)).projects).toEqual([])
  })

  test('says that the emails are invented and the answers prepared', () => {
    expect(viewPage(plain, fresh).origin).toEqual([
      { title: 'Invented emails', text: '4 conversations, as of 20 November.' },
      { title: 'Questions found by: Prepared answers', text: 'Invented example. The questions are a fixed list.' },
    ])
    expect(viewPage(prepared, open(prepared)).origin[1]?.text).toBe(
      'Invented example. The questions are a fixed list, the replies were written by AI.',
    )
  })
})

describe('the top of the list', () => {
  test('counts people, questions and the longest wait', () => {
    expect(viewPage(plain, fresh)).toMatchObject({
      title: '2 people are waiting',
      detail: '3 questions, longest wait 18 days',
      tabTitle: '3 open | Open requests',
    })
  })

  test('says how many questions have no draft, so the counts of the filters add up', () => {
    const start = open(prepared)
    expect(viewPage(prepared, start).detail).toBe('3 questions, longest wait 18 days. 1 has no prepared reply.')
    const replies = materialOf(list, { outcome: 'read', drafts: [replyToAnna], unlistedCount: 0 })
    expect(viewPage(replies, start).detail).toBe('3 questions, longest wait 18 days. 2 have no prepared reply.')
    expect(viewPage(prepared, chooseProject(prepared, start, 'Solar A')).detail).toBe(
      '2 questions, longest wait 18 days',
    )
    expect(viewPage(prepared, chooseProject(prepared, start, 'Wind B')).detail).toBe('1 question, waiting for 1 day')
  })

  test('uses the singular for one person and one day', () => {
    expect(viewPage(plain, chooseProject(plain, fresh, 'Wind B'))).toMatchObject({
      title: '1 person is waiting in Wind B',
      detail: '1 question, waiting for 1 day',
    })
  })

  test('says it when all questions are from today', () => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-20'))]))
    const view = viewPage(material, open(material))
    expect(view.detail).toBe('1 question from today')
    expect(view.rows).toMatchObject([{ wait: 'Today' }])
    expect(view.question?.asker?.details).toBe('asked today in Solar A')
  })

  test('says yesterday when the day has changed since, where the person is', () => {
    const material = { ...materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-20'))])), timeZone: 'Asia/Tokyo' }
    const later = { ...material, list: { ...material.list, checkedAt: '2026-11-20T15:30:00.000Z' } }
    const view = viewPage(later, open(later))
    expect(view.detail).toBe('1 question from yesterday')
    expect(view.rows).toMatchObject([{ wait: 'Yesterday' }])
    expect(view.question?.asker?.details).toBe('asked yesterday in Solar A')
    const waiting = changeQuestion(later, open(later), view.rows[0]?.id ?? '', { kind: 'waiting', on: 'Eva Keller' })
    expect(viewPage(later, chooseView(later, waiting, 'waiting')).detail).toBe('Longest wait since yesterday')
  })

  test('names the oldest day when some questions are from yesterday', () => {
    const results = ['a', 'b'].map((id) => checked(ask(id, 'Solar A', '2026-11-20')))
    const material = { ...materialOf(listOf(results)), timeZone: 'Asia/Tokyo' }
    const list = { ...material.list, checkedAt: '2026-11-20T15:30:00.000Z' }
    expect(viewPage({ ...material, list }, open(material)).detail).toBe('2 questions, longest wait since yesterday')
  })

  test('says when the project of a question is not known', () => {
    const material = materialOf(
      listOf([checked(ask('a', 'Lease', '2026-11-02')), checked(ask('b', 'Wind B', '2026-11-03'))]),
    )
    const view = viewPage(material, chooseProject(material, open(material), 'Unsorted'))
    expect(view.title).toBe('1 person is waiting in unsorted emails')
    expect(view.rows).toMatchObject([{ project: 'Unsorted' }])
    expect(view.question?.asker?.details).toBe('asked 18 days ago in unsorted emails')
  })

  test('shows the subject instead when the project of no question is known', () => {
    const material = materialOf(
      listOf([checked(ask('a', 'Lease', '2026-11-02')), checked(ask('b', 'Fence', '2026-11-03', paul))]),
    )
    const view = viewPage(material, chooseProject(material, open(material), 'Unsorted'))
    expect(view.title).toBe('2 people are waiting')
    expect(view.rows).toMatchObject([
      { project: 'Lease', label: 'Anna Roth, Lease, 18 days. When is the visit?' },
      { project: 'Fence' },
    ])
    expect(view.question?.asker?.details).toBe('asked 18 days ago')
  })

  test('says in every view what the person sees', () => {
    const state = waitOnTom(answer(fresh, c), a)
    expect(viewPage(plain, chooseView(plain, state, 'waiting'))).toMatchObject({
      title: '1 question is waiting on someone',
      detail: 'Longest wait 18 days',
    })
    expect(viewPage(plain, chooseView(plain, state, 'cleared'))).toMatchObject({
      title: '1 question is cleared',
      detail: 'You can put it back.',
    })
    expect(viewPage(plain, chooseView(plain, state, 'not-checked'))).toMatchObject({
      title: '1 conversation could not be checked',
      detail: 'There may be open questions in here. Please read the emails yourself.',
    })
  })
})

describe('the filter for the next step', () => {
  const start = open(prepared)

  test('shows every step with its count', () => {
    expect(viewPage(prepared, chooseStep(prepared, start, 'ask')).steps).toEqual([
      { step: 'all', label: 'All', count: 3, isSelected: false },
      { step: 'reply', label: 'Reply ready', count: 1, isSelected: false },
      { step: 'ask', label: 'Ask first', count: 1, isSelected: true },
      { step: 'person', label: 'You decide', count: 0, isSelected: false },
    ])
  })

  test('counts inside the chosen project', () => {
    const { steps } = viewPage(prepared, chooseProject(prepared, start, 'Wind B'))
    expect(steps.map(({ count }) => count)).toEqual([1, 0, 0, 0])
  })

  test('is hidden without drafts, outside the open questions and when nothing is open', () => {
    expect(viewPage(plain, fresh).steps).toEqual([])
    expect(viewPage(prepared, chooseView(prepared, start, 'waiting')).steps).toEqual([])
    expect(viewPage(prepared, [a, b, c].reduce(answer, start)).steps).toEqual([])
  })
})

describe('the rows', () => {
  test('are one list with the longest wait first', () => {
    expect(viewPage(plain, fresh).rows).toEqual([
      {
        id: a,
        person: 'Anna Roth',
        project: 'Solar A',
        wait: '18 days',
        isLongWait: true,
        text: VISIT,
        signs: [],
        label: 'Anna Roth, Solar A, 18 days. When is the visit?',
        isSelected: true,
      },
      expect.objectContaining({ id: b, wait: '9 days', isLongWait: false, isSelected: false }),
      expect.objectContaining({ id: c, person: 'Paul Lind', project: 'Wind B', wait: '1 day' }),
    ])
  })

  test('have a sign for the next step, with a kind for its colour', () => {
    expect(viewPage(prepared, open(prepared)).rows.map(({ signs }) => signs)).toEqual([
      [{ kind: 'ask', text: 'Ask Joris Maas first' }],
      [{ kind: 'reply', text: 'Reply is ready' }],
      [],
    ])
  })

  test('have one sentence for people who listen to the page, with the next step at the end', () => {
    expect(viewPage(prepared, open(prepared)).rows[0]?.label).toBe(
      'Anna Roth, Solar A, 18 days. When is the visit? Ask Joris Maas first.',
    )
  })

  test('say in the other views what happened instead of the next step', () => {
    const state = changeQuestion(prepared, waitOnTom(open(prepared), a), b, { kind: 'not-a-question' })
    expect(viewPage(prepared, chooseView(prepared, state, 'waiting')).rows).toMatchObject([
      {
        id: a,
        project: 'Solar A',
        isLongWait: true,
        signs: [{ kind: 'waiting', text: 'Waiting on Tom Falk since today' }],
      },
    ])
    expect(viewPage(prepared, chooseView(prepared, state, 'cleared')).rows).toMatchObject([
      { id: b, isLongWait: false, signs: [{ kind: 'cleared', text: 'Not a question' }] },
    ])
  })

  test('show a thread that could not be checked with its subject and the reason', () => {
    expect(viewPage(plain, chooseView(plain, fresh, 'not-checked')).rows).toEqual([
      {
        id: x,
        person: 'Anna Roth',
        project: '',
        wait: '',
        isLongWait: false,
        text: 'Lease',
        signs: [{ kind: 'check', text: 'Reason: refusal' }],
        label: 'Anna Roth. Lease. Reason: refusal.',
        isSelected: true,
      },
    ])
  })

  test('start with a capital letter, also when the email does not, so the spoken and the shown words are the same', () => {
    const quote = 'when is the visit?'
    const small = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'), { quote })]))
    const view = viewPage(small, open(small))
    expect(view.rows).toMatchObject([{ text: VISIT, label: `Anna Roth, Solar A, 18 days. ${VISIT}` }])
    expect(view.question?.title).toBe(VISIT)
    const [id = ''] = view.rows.map((row) => row.id)
    expect(viewPage(small, changeQuestion(small, open(small), id, { kind: 'answered' })).notice?.question).toBe(VISIT)
  })

  test('leave the list when the question is cleared', () => {
    expect(rowIds(answer(fresh, a))).toEqual([b, c])
  })
})

describe('the open question', () => {
  test('says who asked, their role, when and in which project, and then the question', () => {
    expect(viewPage(prepared, open(prepared)).question).toMatchObject({
      id: a,
      asker: { name: 'Anna Roth', details: 'client, asked 18 days ago in Solar A' },
      title: VISIT,
      status: null,
      warning: null,
    })
  })

  test('says nothing about a role that is not known', () => {
    expect(viewPage(prepared, selectRow(open(prepared), c)).question?.asker).toEqual({
      name: 'Paul Lind',
      details: 'asked 1 day ago in Wind B',
    })
  })

  test('shows the next step, and says so when nothing is prepared', () => {
    const state = open(prepared)
    expect(viewPage(prepared, state).question?.nextStep).toMatchObject({
      kind: 'ask',
      label: 'Next step',
      title: 'Ask Joris Maas first, then tell Anna Roth',
      messages: [
        { details: 'outside partner, joris@pipe-planning.example' },
        { details: 'client, anna@client-a.example' },
      ],
    })
    expect(viewPage(prepared, state).question?.missingDraft).toBeNull()
    expect(viewPage(prepared, selectRow(state, c)).question).toMatchObject({
      nextStep: null,
      missingDraft: {
        title: 'No reply is prepared for this question',
        text: 'Read the emails and answer it yourself.',
      },
    })
  })

  test('does not repeat that nothing is prepared when no question has a draft or the question is cleared', () => {
    expect(viewPage(plain, fresh).question?.missingDraft).toBeNull()
    const cleared = chooseView(prepared, answer(open(prepared), c), 'cleared')
    expect(viewPage(prepared, cleared).question).toMatchObject({ id: c, missingDraft: null })
  })

  test('keeps its messages while it waits on someone, but no longer as something to do', () => {
    const state = chooseView(prepared, waitOnTom(open(prepared), a), 'waiting')
    expect(viewPage(prepared, state).question).toMatchObject({
      status: 'Waiting on Tom Falk since today',
      nextStep: { kind: 'ask', label: 'Prepared earlier', title: 'Messages to Joris Maas and Anna Roth' },
    })
  })

  test('shows every email with the question marked in the right one', () => {
    expect(viewPage(prepared, open(prepared)).question?.conversation).toMatchObject({
      title: 'Email conversation (2)',
      subject: { before: 'Solar A', question: '', after: '' },
      emails: [
        {
          from: 'Anna Roth',
          details: 'client, anna@client-a.example',
          recipients: 'To Mia Berg, copied Tom Falk',
          sentOn: 'Monday 2 November 2026',
          isOutside: true,
          body: { before: 'Hello Mia,\n', question: VISIT, after: '' },
        },
        {
          from: 'Mia Berg',
          details: 'colleague, mia@firm.example',
          isOutside: false,
          body: { before: 'I will check.', question: '' },
        },
      ],
    })
  })

  test('marks a question that is only in the subject line', () => {
    const subject = 'Can you send the yield report for Solar A?'
    const material = materialOf(listOf([checked(ask('a', subject, '2026-11-02'), { quote: subject })]))
    const conversation = viewPage(material, open(material)).question?.conversation
    expect(conversation?.subject).toEqual({ before: '', question: subject, after: '' })
    expect(conversation?.emails[0]?.body.question).toBe('')
  })

  test('marks a question once when the subject repeats it', () => {
    const material = materialOf(listOf([checked(ask('a', VISIT, '2026-11-02'))]))
    const conversation = viewPage(material, open(material)).question?.conversation
    expect(conversation?.subject.question).toBe('')
    expect(conversation?.emails[0]?.body.question).toBe(VISIT)
  })

  test('offers to show the question in the email only when it is marked there', () => {
    const elsewhere = materialOf(
      listOf([checked(ask('a', 'Solar A', '2026-11-02'), { quote: 'Something nobody wrote' })]),
    )
    expect(viewPage(prepared, open(prepared)).question?.isMarkedInEmail).toBe(true)
    expect(viewPage(elsewhere, open(elsewhere)).question?.isMarkedInEmail).toBe(false)
    expect(viewPage(plain, chooseView(plain, fresh, 'not-checked')).question?.isMarkedInEmail).toBe(false)
  })

  test.each([
    ['unclear', { status: 'unclear' as const }, VISIT, 'It is not clear if this was answered.'],
    ['not in the email', { quote: 'Invented words' }, 'Invented words', 'The email does not contain “Invented words”'],
  ])('says why a person must look when it is %s', (_name, change, title, reason) => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'), change)]))
    const view = viewPage(material, open(material))
    expect(view.rows).toMatchObject([{ text: title, signs: [{ kind: 'check', text: 'Check this' }] }])
    expect(view.question).toMatchObject({
      title,
      warning: { title: 'Check this', text: expect.stringContaining(reason) },
    })
  })

  test('is a conversation to read when it could not be checked', () => {
    const view = viewPage(plain, chooseView(plain, fresh, 'not-checked'))
    expect(view.question).toMatchObject({
      id: x,
      asker: null,
      title: 'Lease',
      status: null,
      warning: { title: 'Could not be checked' },
      nextStep: null,
      actions: { hint: 'Did you read the emails?', main: { label: 'I have read it' }, others: [] },
    })
    expect(view.question?.conversation.emails).toHaveLength(2)
  })

  test('says that a conversation is read, and offers to put it back', () => {
    const cleared = chooseView(plain, readUnchecked, 'cleared')
    expect(viewPage(plain, cleared)).toMatchObject({
      title: '1 conversation is cleared',
      rows: [{ id: x, wait: 'Cleared today', signs: [{ kind: 'cleared', text: 'Read' }] }],
      question: {
        status: 'Read',
        warning: { text: 'Any question in this conversation is missing from the list. Reason: refusal.' },
        actions: { main: { label: 'Put back' }, others: [] },
      },
      notice: { change: 'Marked as read', question: 'Lease' },
    })
    const back = takeAction(plain, cleared, { kind: 'put-back' })
    expect(viewPage(plain, back).notice?.change).toBe('Back in “Could not be checked”')
    expect(viewPage(plain, chooseView(plain, answer(readUnchecked, a), 'cleared')).title).toBe(
      '1 question and 1 conversation are cleared',
    )
  })

  test('says what somebody else did with a conversation', () => {
    const start = chooseView(plain, fresh, 'not-checked')
    const saved = { mark: { kind: 'no-reply-needed' as const }, version: 1, changedAt: '2026-11-12T09:00:00.000Z' }
    const adopted = adoptMarks(plain, start, adoptLoadedMarks(start, { outcome: 'read', marks: { [x]: saved } }))
    expect(viewPage(plain, adopted).question?.changeOfOthers).toBe('Somebody else marked this as read')
  })
})

test.each([
  ['refusal', 'Reason: refusal.'],
  ['The key is missing.', 'Reason: The key is missing.'],
])('the reason "%s" ends with one full stop', (reason, ending) => {
  const material = materialOf(listOf([answeredWith(ask('x', 'Lease', '2026-11-10'), { outcome: 'failed', reason })]))
  const view = viewPage(material, chooseView(material, open(material), 'not-checked'))
  expect(view.question?.warning?.text.endsWith(`when you are done. ${ending}`)).toBe(true)
})

describe('the actions', () => {
  const actionsOf = (state: PageState) => viewPage(prepared, state).question?.actions
  const labelsOf = (state: PageState) => {
    const actions = actionsOf(state)
    return { main: actions?.main.label, others: actions?.others.map(({ label }) => label) }
  }
  const start = open(prepared)

  test.each([
    ['a prepared reply', b],
    ['no draft', c],
  ])('with %s the main button marks it as answered', (_name, id) => {
    expect(labelsOf(selectRow(start, id))).toEqual({
      main: 'Mark as answered',
      others: ['Not a question', 'Waiting on someone'],
    })
  })

  test('when someone else must be asked, one click sets it to waiting on that person', () => {
    expect(labelsOf(start)).toEqual({
      main: 'Mark as waiting on Joris Maas',
      others: ['Not a question', 'Waiting on someone else', 'Mark as answered'],
    })
    const action = actionsOf(start)?.main.action
    expect(action && takeAction(prepared, start, action)).toMatchObject({
      marks: { [a]: { kind: 'waiting', on: 'Joris Maas' } },
      selectedId: b,
    })
  })

  test('a question that waits can be answered, put back or get another name', () => {
    expect(labelsOf(chooseView(prepared, waitOnTom(start, a), 'waiting'))).toEqual({
      main: 'Mark as answered',
      others: ['Not a question', 'Change the name', 'Put back'],
    })
  })

  test('a cleared question can be put back', () => {
    const state = chooseView(prepared, answer(start, a), 'cleared')
    expect(viewPage(prepared, state).question?.status).toBe('Answered')
    expect(actionsOf(state)).toEqual({
      hint: 'Is this question still open?',
      main: { label: 'Put back', action: { kind: 'put-back' } },
      others: [],
    })
  })

  test('a question that was once marked as needing no reply is cleared and can be put back', () => {
    const saved = { mark: { kind: 'no-reply-needed' as const }, version: 1, changedAt: '2026-11-12T09:00:00.000Z' }
    const marks = { outcome: 'read' as const, marks: { [a]: saved } }
    const state = chooseView(prepared, openPage(prepared, { ...nothingSaved, marks }), 'cleared')
    expect(viewPage(prepared, state).rows).toMatchObject([
      { id: a, signs: [{ kind: 'cleared', text: 'No reply needed' }] },
    ])
    expect(labelsOf(state)).toEqual({ main: 'Put back', others: [] })
  })

  test('the form starts with the present name, and empty when there is none', () => {
    expect(viewPage(prepared, start).question?.naming).toBeNull()
    expect(viewPage(prepared, startNaming(start)).question?.naming).toEqual({
      label: 'Who are you waiting for?',
      name: '',
      suggestions: ['Anna Roth', 'Mia Berg', 'Tom Falk'],
      problem: null,
    })
    const waiting = startNaming(chooseView(prepared, waitOnTom(start, a), 'waiting'))
    expect(viewPage(prepared, waiting).question?.naming?.name).toBe('Tom Falk')
  })

  test('the form says what is missing when the name is empty', () => {
    const state = savePerson(prepared, startNaming(start), '  ')
    expect(viewPage(prepared, state).question?.naming?.problem).toBe('Write the name of the person.')
  })
})

test('repeats what was changed and for which question', () => {
  expect(viewPage(plain, fresh).notice).toBeNull()
  expect(viewPage(plain, answer(fresh, a)).notice).toEqual({
    change: 'Marked as answered',
    question: VISIT,
    changesToUndo: null,
  })
  expect(viewPage(plain, waitOnTom(fresh, a)).notice).toMatchObject({ change: 'Waiting on Tom Falk', question: VISIT })
  expect(viewPage(plain, changeQuestion(plain, fresh, a, { kind: 'not-a-question' })).notice?.change).toBe(
    'Marked as not a question',
  )
  expect(viewPage(plain, changeQuestion(plain, answer(fresh, a), a, null)).notice?.change).toBe('Back on the open list')
})

test('says how many changes can be undone when it is more than one', () => {
  const twice = answer(answer(fresh, a), b)
  expect(viewPage(plain, twice).notice?.changesToUndo).toBe('2 changes can be undone')
  expect(viewPage(plain, undoLastChange(plain, twice)).notice?.changesToUndo).toBeNull()
})

test('says in one line what somebody else did with the open question, and keeps the form for a name', () => {
  expect(viewPage(plain, fresh).question?.changeOfOthers).toBeNull()
  const marks = { [a]: { mark: { kind: 'answered' as const }, version: 1, changedAt: '2026-11-12T09:00:00.000Z' } }
  const adopt = (state: PageState) => adoptMarks(plain, state, adoptLoadedMarks(state, { outcome: 'read', marks }))
  expect(viewPage(plain, adopt(selectRow(fresh, a))).question).toMatchObject({
    changeOfOthers: 'Somebody else marked this as answered',
    status: 'Answered',
    actions: { main: { label: 'Put back' }, others: [] },
    naming: null,
  })
  expect(viewPage(plain, adopt(startNaming(selectRow(fresh, a)))).question).toMatchObject({
    changeOfOthers: 'Somebody else marked this as answered',
    actions: { main: { label: 'Put back' }, others: [{ action: { kind: 'name-person' } }] },
    naming: { label: 'Who are you waiting for?' },
  })
})

test.each([
  [{ kind: 'not-a-question' } as const, 'Your choice: Not a question'],
  [null, 'Your choice: Open'],
])('says who was first, for which question, and what this person had chosen: %o', (mine, words) => {
  expect(viewPage(plain, fresh).conflict).toBeNull()
  const saved = { mark: { kind: 'answered' as const }, version: 1, changedAt: '2026-11-12T09:00:00.000Z' }
  const late: PageState = { ...answer(fresh, a), savedMarks: { [a]: saved }, conflicts: [{ itemId: a, mine }] }
  expect(viewPage(plain, late).conflict).toEqual({
    title: 'Somebody else marked this as answered before you',
    mine: words,
    question: VISIT,
  })
})

describe('an empty view says what it means and what to do next', () => {
  const allDone = [a, b, c].reduce(answer, fresh)
  const follow = (material: PageMaterial, state: PageState): PageState => {
    const action = viewPage(material, state).empty?.action
    return action && 'place' in action ? goTo(material, state, action.place) : state
  }

  test('there is no such text while there are rows', () => {
    expect(viewPage(plain, fresh).empty).toBeNull()
  })

  test('no question with this next step', () => {
    const state = chooseStep(prepared, chooseProject(prepared, open(prepared), 'Wind B'), 'reply')
    expect(viewPage(prepared, state)).toMatchObject({
      title: '1 person is waiting in Wind B',
      question: null,
      empty: {
        text: 'No reply is ready here. There is still 1 open question without this filter.',
        action: { label: 'Show all open questions' },
      },
    })
    expect(follow(prepared, state)).toMatchObject({ step: 'all', project: 'Wind B', selectedId: c })
  })

  test('nothing left in this project', () => {
    const state = chooseProject(plain, answer(fresh, c), 'Wind B')
    expect(viewPage(plain, state)).toMatchObject({
      title: 'Nothing is left to answer in Wind B',
      detail: '',
      empty: { text: 'Other projects still have 2 open questions.', action: { label: 'Show all projects' } },
    })
    expect(follow(plain, state)).toMatchObject({ project: null, selectedId: a })
  })

  test('nothing left at all, but a thread could not be checked', () => {
    expect(viewPage(plain, allDone)).toMatchObject({
      title: 'Nothing is left to answer',
      empty: {
        text: '1 conversation could not be checked. There may be open questions in it.',
        action: { label: 'Read what could not be checked' },
      },
    })
    expect(follow(plain, allDone)).toMatchObject({ view: 'not-checked', selectedId: x })
  })

  test('nothing left at all, but someone else still has to answer', () => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'))]))
    const [id = ''] = material.list.items.map((item) => item.id)
    const state = changeQuestion(material, open(material), id, { kind: 'waiting', on: 'Tom Falk' })
    expect(viewPage(material, state).empty).toMatchObject({
      text: '1 question is waiting on someone. Ask again if the answer takes too long.',
      action: { label: 'Show who we are waiting for' },
    })
    expect(follow(material, state)).toMatchObject({ view: 'waiting', selectedId: id })
  })

  test('everything cleared', () => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'))]))
    const [id = ''] = material.list.items.map((item) => item.id)
    const state = changeQuestion(material, open(material), id, { kind: 'answered' })
    expect(viewPage(material, state).empty).toMatchObject({
      text: 'Everything is answered. Nobody is waiting for you.',
      action: { label: 'Show cleared questions', isQuiet: true },
    })
    expect(follow(material, state)).toMatchObject({ view: 'cleared', selectedId: id })
  })

  test('no question found, and a thread that failed does not count as checked', () => {
    const nothing: FinderAnswer = { outcome: 'checked', found: [] }
    const allChecked = materialOf(listOf([answeredWith(ask('a', 'Solar A', '2026-11-02'), nothing)]))
    expect(viewPage(allChecked, open(allChecked))).toMatchObject({
      title: 'No open questions were found',
      empty: { text: '1 conversation was checked. You have nothing to do here.', action: null },
    })
    const partly = materialOf(
      listOf([
        answeredWith(ask('a', 'Solar A', '2026-11-02'), nothing),
        answeredWith(ask('b', 'Solar A', '2026-11-03'), { outcome: 'failed', reason: 'refusal' }),
      ]),
    )
    expect(viewPage(partly, open(partly)).empty?.text).toBe(
      '1 conversation could not be checked. There may be open questions in it.',
    )
  })

  test('does not call the mailbox empty when no thread could be checked', () => {
    const broken = materialOf(
      listOf([answeredWith(ask('a', 'Solar A', '2026-11-02'), { outcome: 'failed', reason: 'no key' })]),
    )
    expect(viewPage(broken, open(broken))).toMatchObject({
      title: 'The emails could not be checked',
      empty: { action: { place: { view: 'not-checked' } } },
    })
  })

  test('nobody to wait for', () => {
    const state = chooseView(plain, fresh, 'waiting')
    expect(viewPage(plain, state)).toMatchObject({
      title: 'No question is waiting on someone',
      empty: {
        text: 'Do you need an answer from someone else first? Open the question and choose “Waiting on someone”. It then moves here.',
        action: { label: 'Show open questions' },
      },
    })
    expect(follow(plain, state)).toMatchObject({ view: 'open', selectedId: a })
  })

  test('nothing cleared yet', () => {
    expect(viewPage(plain, chooseView(plain, fresh, 'cleared'))).toMatchObject({
      title: 'No question is cleared',
      empty: {
        text: 'Questions that you mark as “answered” or “not a question” move here. You can put them back.',
        action: { label: 'Show open questions' },
      },
    })
  })

  test('nothing here in this project, but in another one', () => {
    const state = chooseView(plain, chooseProject(plain, answer(fresh, a), 'Wind B'), 'cleared')
    expect(viewPage(plain, state)).toMatchObject({
      title: 'No question is cleared in Wind B',
      empty: { text: 'Other projects have 1 question here.', action: { label: 'Show all projects' } },
    })
    expect(follow(plain, state)).toMatchObject({ view: 'cleared', project: null, selectedId: a })
  })
})

describe('the notes', () => {
  test('explain that there are no drafts yet', () => {
    expect(viewPage(plain, fresh).notes).toMatchObject([{ title: 'No prepared replies yet' }])
    expect(viewPage(prepared, open(prepared)).notes).toEqual([])
  })

  test('say that the drafts are broken, and the list is still complete', () => {
    const view = viewPage({ ...plain, drafts: { outcome: 'broken', reason: 'Not a list' } }, fresh)
    expect(view.notes).toMatchObject([{ title: 'The prepared replies could not be read' }])
    expect({ ...view, notes: [] }).toEqual({ ...viewPage(plain, fresh), notes: [] })
  })

  test('say when the browser does not save the chosen project', () => {
    expect(viewPage(prepared, open(prepared), false).notes).toMatchObject([
      { title: 'The chosen project is not saved' },
    ])
  })

  test('say as a problem why a choice could not be saved, and what the person can do', () => {
    const failedSave = { itemIds: [a], reason: 'The database could not be opened (EACCES)' }
    expect(viewPage(prepared, { ...answer(open(prepared), a), failedSave })).toMatchObject({
      notes: [],
      problems: [
        {
          title: 'Your choices are not saved',
          text: 'Your last choices are not saved yet. Keep this page open and try again. The database could not be opened (EACCES).',
        },
      ],
    })
  })

  test('do not let the message about the last change report success for a choice that was not saved', () => {
    const changed = answer(answer(open(prepared), a), b)
    const changeFor = (itemId: string) =>
      viewPage(prepared, { ...changed, failedSave: { itemIds: [itemId], reason: 'The disk is full' } }).notice?.change
    expect(changeFor(b)).toBe('“Marked as answered” is not saved yet')
    expect(viewPage(prepared, changed).notice?.change).toBe('Marked as answered')
  })

  test('say so after an undo as long as the server may still have the choice, and not longer', () => {
    const failedSave = { itemIds: [a], reason: 'The database could not be opened (EACCES)' }
    const undone = { ...changeQuestion(prepared, answer(open(prepared), a), a, null), failedSave }
    const lostSave = { itemId: a, mark: { kind: 'answered' as const }, seenVersion: 0 }
    expect(viewPage(prepared, { ...undone, unansweredSaves: [lostSave] }).problems).toMatchObject([
      { title: 'Your choices are not saved' },
    ])
    expect(viewPage(prepared, undone).problems).toEqual([])
  })

  test('say that answered questions can look open when the saved choices could not be read', () => {
    const marksProblem = 'The database could not be opened (EACCES)'
    expect(viewPage(prepared, { ...open(prepared), marksProblem }).problems).toEqual([
      {
        title: 'The saved choices could not be read',
        text: 'The database could not be opened (EACCES). A question that is already answered can look open here.',
      },
    ])
  })

  test('say nothing about drafts when there is no question', () => {
    const empty = materialOf(
      listOf([answeredWith(ask('a', 'Solar A', '2026-11-02'), { outcome: 'checked', found: [] })]),
    )
    expect(viewPage(empty, open(empty)).notes).toEqual([])
  })
})

test('an email of the mailbox owner is not shown as coming from outside', () => {
  const owner = { name: 'Mia Berg', address: 'mia@mail.example', isOwn: true }
  const conversation = makeCase('own', 'holding-reply', 'Visit', [
    { day: '2026-11-02', from: anna, to: [owner], body: VISIT },
    { day: '2026-11-03', from: owner, to: [anna], body: 'I will check.' },
  ])
  const material = materialOf(listOf([checked(conversation)]))
  expect(viewPage(material, open(material)).question?.conversation?.emails).toMatchObject([
    { from: 'Anna Roth', isOutside: true },
    { from: 'Mia Berg', isOutside: false },
  ])
})

test('does not suggest the paid agent for the own emails of a person, because it only reads the invented ones', () => {
  expect(viewPage(plain, fresh).notes).toMatchObject([{ text: expect.stringContaining('vp run agent') }])
  expect(
    viewPage(
      materialOf({
        ...list,
        ownMail: { label: 'Clients', fetchedAt: null, leftOutCount: 0, withoutTextCount: 0, keepEmailsDays: 90 },
      }),
      fresh,
    ).notes,
  ).toEqual([])
})

describe('the own emails of a person', () => {
  const ownMail = {
    label: 'Clients',
    fetchedAt: '2026-11-09T08:00:00.000Z',
    leftOutCount: 0,
    withoutTextCount: 0,
    keepEmailsDays: 90,
  }

  test('that have none with the label do not look like finished work, and the page says what to do', () => {
    const nothing = materialOf({ ...listOf([]), ownMail })
    const { title, empty } = viewPage(nothing, open(nothing))
    expect(title).toBe('No emails have the label “Clients” yet')
    expect(empty).toEqual({
      text: 'In Gmail, give this label to the client emails you want to check. Only emails of the last 30 days are read.',
      action: { label: 'Check for new email', fetches: true },
    })
  })

  test('do not say that no email has the label when some were left out', () => {
    const leftOut = materialOf({ ...listOf([]), ownMail: { ...ownMail, leftOutCount: 1 } })
    expect(viewPage(leftOut, open(leftOut)).title).not.toContain('No emails have the label')
  })

  test('were checked when there are some, also without an open question', () => {
    const answered = answeredWith(ask('a', 'Solar A', '2026-11-02'), { outcome: 'checked', found: [] })
    const checked = materialOf({ ...listOf([answered]), ownMail })
    expect(viewPage(checked, open(checked))).toMatchObject({
      title: 'No open questions were found',
      empty: { text: expect.stringContaining('1 conversation was checked') },
    })
  })

  test.each([
    [1, '1 email without readable text is left out.'],
    [2, '2 emails without readable text are left out.'],
  ])('say how many of them have no text to read: %d', (withoutTextCount, words) => {
    const shown = materialOf({ ...list, ownMail: { ...ownMail, withoutTextCount } })
    expect(viewPage(shown, fresh).origin[0]?.text).toContain(words)
    expect(viewPage(materialOf({ ...list, ownMail }), fresh).origin[0]?.text).not.toContain('left out')
    const nothingToRead = materialOf({ ...listOf([]), ownMail: { ...ownMail, withoutTextCount } })
    expect(viewPage(nothingToRead, open(nothingToRead)).title).not.toContain('No emails have the label')
  })

  test('come with a note when the prepared replies could not be read, but not when there are none', () => {
    const broken: PageDrafts = { outcome: 'broken', reason: 'The disk is full' }
    const shown = { ...materialOf({ ...list, ownMail }), drafts: broken }
    expect(viewPage(shown, fresh).notes).toMatchObject([{ title: 'The prepared replies could not be read' }])
    expect(viewPage(materialOf({ ...list, ownMail }), fresh).notes).toEqual([])
  })

  test('show the day when they were checked, and the invented ones the day of the list', () => {
    const shown = materialOf({ ...list, ownMail })
    expect(viewPage(shown, fresh).origin[0]?.text).toMatch(
      /conversations?, checked on 9 November\. A conversation is deleted here 90 days after its last email\. While .* take its label away\.$/,
    )
    expect(viewPage(plain, fresh).origin[0]?.text).toMatch(/conversations?, as of \d+ \w+\.$/)
  })
})

describe('a list that did not load', () => {
  const account = { canFetch: true, isFetching: false }
  const missing = { status: 410, text: 'Some emails are missing' }

  test('tells a person who signed in what helps, without a command of the terminal', () => {
    for (const status of [null, 500, 404]) {
      const { title, text, action } = describeListProblem({ status, text: null }, { account, hasList: false })
      expect(action).toBe('try-again')
      expect(title).toBe('The list did not load')
      expect(text).toMatch(/[Tt]ry again.*tell the person who runs this tool\.$/)
      expect(text).not.toMatch(/vp run|terminal/)
    }
  })

  test('offers to fetch emails that are missing, unless that runs already or needs a sign-in', () => {
    const problemFor = (canFetch: boolean, isFetching: boolean) =>
      describeListProblem(missing, { account: { canFetch, isFetching }, hasList: false })
    expect(problemFor(true, false)).toMatchObject({ text: 'Some emails are missing.', action: 'fetch-emails' })
    expect(problemFor(false, false)).toMatchObject({ text: 'Some emails are missing.', action: null })
    expect(problemFor(false, true)).toMatchObject({ title: 'Your emails are being fetched', action: null })
  })

  test('says that the list on the page is the one from before', () => {
    const { title, text } = describeListProblem(missing, { account, hasList: true })
    expect(title).toBe('The new list did not load')
    expect(text).toBe('Some emails are missing. The list shows the emails from before.')
  })

  test('names the command only as an extra line, and only when nobody signs in', () => {
    const answer = { status: null, text: null }
    const signedOut = describeListProblem(answer, { account: null, hasList: false })
    expect(signedOut.text).toBe(describeListProblem(answer, { account, hasList: false }).text)
    expect(signedOut.help).toContain('vp run start')
    expect(describeListProblem(answer, { account, hasList: false }).help).toBeNull()
  })
})

describe('other questions of the same conversation', () => {
  const FENCE = 'How high is the fence?'
  const ROAD = 'is the road\nready?'
  const { thread } = makeCase('m', 'direct', 'Solar A', [
    { day: '2026-11-11', from: anna, to: [mia], body: `${VISIT}\n${FENCE}\n${ROAD}` },
  ])
  const found = [VISIT, FENCE, ROAD].map((quote): FoundQuestion => ({ emailId: 'm-1', quote, status: 'open' }))
  const material = materialOf(
    listOf([{ thread, answer: { outcome: 'checked', found } }, checked(ask('b', 'Solar A', '2026-11-02'))]),
  )
  const idOf = (quote: string): string =>
    material.list.items.find((item) => item.threadId === 'm' && item.quote === quote)?.id ?? ''
  const state = selectRow(open(material), idOf(VISIT))
  const othersOf = (now: PageState) => viewPage(material, now).question?.conversation.otherQuestions

  test('are named above the emails, so one reply can answer all of them', () => {
    expect(othersOf(state)).toEqual({
      title: 'This conversation has 2 more open questions',
      questions: [
        { id: idOf(FENCE), text: FENCE },
        { id: idOf(ROAD), text: 'Is the road ready?' },
      ],
    })
  })

  test('are left out when they are answered', () => {
    const answered = changeQuestion(material, state, idOf(FENCE), { kind: 'answered' })
    expect(othersOf(selectRow(answered, idOf(VISIT)))?.title).toBe('This conversation has 1 more open question')
  })

  test('are not mentioned when there are none', () => {
    expect(viewPage(plain, selectRow(fresh, a)).question?.conversation.otherQuestions).toBeNull()
  })
})

describe('the search', () => {
  test('says how many questions match', () => {
    expect(viewPage(plain, fresh).search).toEqual({ text: '', result: null })
    expect(viewPage(plain, searchFor(plain, fresh, 'anna')).search).toEqual({
      text: 'anna',
      result: '2 questions match',
    })
    expect(viewPage(plain, searchFor(plain, fresh, 'wind b')).search?.result).toBe('1 question matches')
  })

  test('leaves the counts and the title as they are', () => {
    const { title, views } = viewPage(plain, searchFor(plain, fresh, 'wind b'))
    expect(title).toBe(viewPage(plain, fresh).title)
    expect(views).toEqual(viewPage(plain, fresh).views)
  })

  test('that finds nothing says so and can be cleared', () => {
    const state = searchFor(plain, fresh, ' crane ')
    const view = viewPage(plain, state)
    expect(view.search?.result).toBe('No question matches')
    expect(view.empty).toEqual({
      text: 'No question matches “crane”.',
      action: { label: 'Clear the search', place: { search: '' } },
    })
  })

  test('that finds nothing here says when another list has it', () => {
    const state = searchFor(plain, answer(fresh, c), 'wind b')
    expect(viewPage(plain, state).empty?.text).toBe('No question matches “wind b” here. “Cleared” has 1 match.')
    const elsewhere = chooseProject(plain, searchFor(plain, fresh, 'wind b'), 'Solar A')
    expect(viewPage(plain, elsewhere).empty?.text).toBe(
      'No question matches “wind b” here. Without the other filters there is 1 match.',
    )
  })

  test('is not offered where there is nothing to search', () => {
    expect(viewPage(plain, chooseView(plain, fresh, 'cleared')).search).toBeNull()
  })

  test('stays when the last match leaves the list, so the person can clear it', () => {
    const cleared = changeQuestion(plain, searchFor(plain, fresh, 'wind b'), c, { kind: 'answered' })
    expect(viewPage(plain, cleared).search?.text).toBe('wind b')
  })
})

describe('the note about new questions', () => {
  const more = (...ids: string[]): PageMaterial =>
    materialOf({
      ...list,
      items: [...list.items, ...ids.map((id) => ({ ...list.items[0]!, id, daysWaiting: 0 }))],
    })
  const after = (material: PageMaterial) => adoptList(material, fresh, { outcome: 'read', marks: {} })

  test('is not there when nothing arrived', () => {
    expect(viewPage(plain, fresh).newQuestions).toBeNull()
    expect(viewPage(plain, after(plain)).newQuestions).toBeNull()
  })

  test('counts what arrived since the page opened', () => {
    expect(viewPage(more('n1'), after(more('n1'))).newQuestions).toBe('1 new question since you opened this page')
    expect(viewPage(more('n1', 'n2'), after(more('n1', 'n2'))).newQuestions).toBe(
      '2 new questions since you opened this page',
    )
  })

  test('goes away when somebody else answered the question', () => {
    const material = more('n1')
    const marks = { n1: { mark: { kind: 'answered' as const }, version: 1, changedAt: '2026-12-05T09:00:00.000Z' } }
    const state = after(material)
    const answered = adoptMarks(material, state, adoptLoadedMarks(state, { outcome: 'read', marks }))
    expect(viewPage(material, answered).newQuestions).toBeNull()
  })
})

describe('the day of a change', () => {
  const savedOn = (days: Record<string, string>, mark: Mark): PageState =>
    openPage(plain, {
      ...nothingSaved,
      marks: {
        outcome: 'read',
        marks: Object.fromEntries(
          Object.entries(days).map(([id, day]) => [id, { mark, version: 1, changedAt: `${day}T15:00:00.000Z` }]),
        ),
      },
    })

  test('stands beside a cleared question, with the newest change first', () => {
    const state = savedOn({ [a]: '2026-12-03', [b]: '2026-12-04' }, { kind: 'answered' })
    const { rows } = viewPage(plain, chooseView(plain, answer(state, c), 'cleared'))
    expect(rows.map(({ id, wait }) => [id, wait])).toEqual([
      [c, 'Cleared today'],
      [b, 'Cleared yesterday'],
      [a, 'Cleared on 3 December'],
    ])
  })

  test('is the day of the person who looks, also beside the emails and the time of the check', () => {
    const state = savedOn({ [a]: '2026-12-03', [b]: '2026-12-04' }, { kind: 'answered' })
    const inTokyo = {
      ...plain,
      timeZone: 'Asia/Tokyo',
      list: {
        ...plain.list,
        ownMail: {
          label: 'Clients',
          fetchedAt: '2026-12-04T15:00:00.000Z',
          leftOutCount: 0,
          withoutTextCount: 0,
          keepEmailsDays: 90,
        },
        threads: plain.list.threads.map((thread) => ({
          ...thread,
          emails: thread.emails.map((email) => ({ ...email, sentAt: '2026-11-02T15:30:00.000Z' })),
        })),
      },
    }
    const view = viewPage(inTokyo, chooseView(inTokyo, state, 'cleared'))
    expect(view.rows.map(({ wait }) => wait)).toEqual(['Cleared today', 'Cleared yesterday'])
    expect(JSON.stringify(view.origin)).toContain('checked on 5 December')
    expect(view.question?.conversation.emails[0]?.sentOn).toBe('Tuesday 3 November 2026')
  })

  test('says since when a question waits on someone', () => {
    const state = savedOn({ [a]: '2026-12-03', [b]: '2026-12-04' }, { kind: 'waiting', on: 'Eva Keller' })
    const view = viewPage(plain, selectRow(chooseView(plain, state, 'waiting'), a))
    expect(view.rows.map(({ id, wait, signs }) => [id, wait, signs[0]?.text])).toEqual([
      [a, '18 days', 'Waiting on Eva Keller since 3 December'],
      [b, '9 days', 'Waiting on Eva Keller since yesterday'],
    ])
    expect(view.question?.status).toBe('Waiting on Eva Keller since 3 December')
  })
})

describe('when every conversation that could not be checked is read', () => {
  test('the view says so and leads back to the open questions', () => {
    expect(viewPage(plain, readUnchecked)).toMatchObject({
      title: 'Nothing is left to read',
      detail: '',
      empty: { text: 'You have read everything that could not be checked.', action: { label: 'Show open questions' } },
    })
  })

  test('the open list does not ask to read them again', () => {
    const done = chooseView(plain, [a, b, c].reduce(answer, readUnchecked), 'open')
    expect(viewPage(plain, done).empty?.text).toBe('Everything is answered. Nobody is waiting for you.')
    const broken = materialOf(
      listOf([answeredWith(ask('a', 'Solar A', '2026-11-02'), { outcome: 'failed', reason: 'no key' })]),
    )
    const [id = ''] = broken.list.notChecked.map((unchecked) => unchecked.id)
    const read = changeQuestion(broken, open(broken), id, { kind: 'no-reply-needed' })
    expect(viewPage(broken, read).title).toBe('Nothing is left to answer')
  })
})

test('the form for the name offers the people of the conversation, but not the person who reads it', () => {
  const owner = { ...mia, isOwn: true }
  const { thread } = makeCase('own', 'direct', 'Visit', [
    { day: '2026-11-02', from: anna, to: [owner], cc: [tom], body: VISIT },
    { day: '2026-11-03', from: paul, to: [owner, anna], body: 'I would like to know it too.' },
  ])
  const material = materialOf(
    listOf([{ thread, answer: { outcome: 'checked', found: [{ emailId: 'own-1', quote: VISIT, status: 'open' }] } }]),
  )
  const names = viewPage(material, startNaming(open(material))).question?.naming?.suggestions
  expect(names).toEqual(['Anna Roth', 'Tom Falk', 'Paul Lind'])
})
