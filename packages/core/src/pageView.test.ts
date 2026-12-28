import { describe, expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase, type Case } from './case.ts'
import type { PageDraft, PageDrafts } from './pageDrafts.ts'
import { buildPageList, type PageList } from './pageList.ts'
import {
  changeQuestion,
  chooseProject,
  chooseStep,
  chooseView,
  goTo,
  openPage,
  selectRow,
  takeAction,
  undoLastChange,
  type PageState,
  type ViewName,
} from './pageState.ts'
import { viewPage, type PageMaterial, type QuestionRow } from './pageView.ts'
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

const noDrafts: PageDrafts = { outcome: 'read', drafts: [], unlistedCount: 0 }
const materialOf = (list: PageList, drafts = noDrafts): PageMaterial => ({ list, drafts, isWide: true })
const open = (material: PageMaterial): PageState => openPage(material, { marks: null, project: null })

const list = listOf([
  checked(ask('b', 'Solar A', '2026-11-11')),
  checked(ask('c', 'Wind B', '2026-11-19', paul)),
  checked(ask('a', 'Solar A', '2026-11-02')),
  answeredWith(ask('x', 'Lease', '2026-11-10'), { outcome: 'failed', reason: 'refusal' }),
])
const [a = '', b = '', c = ''] = ['a', 'b', 'c'].map((id) => list.items.find(({ threadId }) => threadId === id)?.id)

const plain = materialOf(list)
const fresh = open(plain)

const askJoris: PageDraft = {
  requestId: a,
  nextStep: 'ask',
  messages: [
    { name: 'Anna Roth', address: 'anna@client-a.example', copyTo: null, wish: null, isAnswer: true, text: 'Hello Anna' },
    { name: 'Joris Maas', address: 'joris@pipe-planning.example', copyTo: null, wish: null, isAnswer: false, text: 'Hello Joris' },
  ],
  sources: [{ title: 'Visit plan', day: '2026-11-04', passages: [] }],
  reason: 'Joris Maas plans the visit',
}
const replyToAnna: PageDraft = { ...askJoris, requestId: b, nextStep: 'reply', messages: askJoris.messages.slice(0, 1) }
const decideYourself: PageDraft = { ...askJoris, requestId: c, nextStep: 'person', messages: [], reason: 'This is a promise' }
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
const afterReload = (state: PageState): PageState =>
  openPage(plain, { marks: JSON.stringify(state.marks), project: state.project })
const waitOnTom = (state: PageState, id: string): PageState =>
  changeQuestion(plain, state, id, { kind: 'waiting', on: 'Tom Falk' })
const questionRows = (material: PageMaterial, state: PageState): QuestionRow[] =>
  viewPage(material, state).rows.filter((row) => row.kind === 'question')

describe('the views and projects', () => {
  test('are shown with their counts', () => {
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
    const state = chooseView(material, open(material), 'cleared')
    expect(viewPage(material, state).views.map(({ view }) => view)).toEqual(['open', 'waiting', 'cleared'])
  })

  test('has no views as long as nothing is marked and every thread was checked', () => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'))]))
    const [id = ''] = material.list.items.map((item) => item.id)
    const start = open(material)
    expect(viewPage(material, start).views).toEqual([])
    expect(viewPage(material, chooseView(material, start, 'waiting')).views).toHaveLength(3)
    const cleared = changeQuestion(material, start, id, { kind: 'no-reply-needed' })
    expect(viewPage(material, cleared).views.map(({ count }) => count)).toEqual([0, 0, 1])
  })

  test('shows every project with its open questions', () => {
    const state = chooseProject(plain, answer(fresh, a), 'Wind B')
    expect(viewPage(plain, state).projects).toEqual([
      { project: null, label: 'All projects', count: 2, isSelected: false },
      { project: 'Solar A', label: 'Solar A', count: 1, isSelected: false },
      { project: 'Wind B', label: 'Wind B', count: 1, isSelected: true },
    ])
  })

  test('puts the questions without a known project last', () => {
    const material = materialOf(
      listOf([checked(ask('a', 'Lease', '2026-11-02')), checked(ask('b', 'Wind B', '2026-11-03'))]),
    )
    expect(viewPage(material, open(material)).projects.map(({ label }) => label)).toEqual(['All projects', 'Wind B', 'Unsorted'])
  })

  test('offers no choice when there is only one project', () => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'))]))
    expect(viewPage(material, open(material)).projects).toEqual([])
  })

  test('ends with what the app never does and where the list comes from', () => {
    expect(viewPage(plain, fresh).footer).toEqual([
      'This app never sends email. You copy the message and send it from your own mail.',
      'Invented emails: 4 threads, as of 20 November.',
      'Questions found by: Prepared answers. Known answers for trying this page, not an AI result.',
    ])
  })
})

describe('the top of the page', () => {
  test('has the name of the page and says how many questions are waiting', () => {
    expect(viewPage(plain, fresh)).toMatchObject({
      title: 'Open requests',
      summary: '3 questions are waiting',
      tabTitle: '3 open | Open requests',
    })
  })

  test('uses the singular for one question and names the chosen project', () => {
    expect(viewPage(plain, chooseProject(plain, fresh, 'Wind B')).summary).toBe('1 question is waiting in Wind B')
  })

  test('says when the project of a question is not known', () => {
    const material = materialOf(listOf([checked(ask('a', 'Lease', '2026-11-02'))]))
    const view = viewPage(material, chooseProject(material, open(material), 'Unsorted'))
    expect(view.summary).toBe('1 question is waiting in unsorted emails')
    expect(view.question?.details).toBe('Unsorted emails, asked on Monday 2 November')
  })

  test('says in every view what the person sees', () => {
    const state = waitOnTom(answer(fresh, c), a)
    const summaryOf = (view: ViewName): string => viewPage(plain, chooseView(plain, state, view)).summary
    expect(summaryOf('waiting')).toBe('1 question is waiting on someone')
    expect(summaryOf('cleared')).toBe('1 question is cleared')
    expect(summaryOf('not-checked')).toBe('1 thread could not be checked')
    expect(viewPage(plain, chooseView(plain, state, 'cleared')).title).toBe('Open requests')
  })
})

describe('the filter for the next step', () => {
  const start = open(prepared)

  test('shows every step with its count', () => {
    expect(viewPage(prepared, chooseStep(prepared, start, 'ask')).steps).toEqual([
      { step: 'all', label: 'All', count: 3, isSelected: false },
      { step: 'reply', label: 'Reply ready', count: 1, isSelected: false },
      { step: 'ask', label: 'Ask first', count: 1, isSelected: true },
      { step: 'nothing', label: 'Nothing prepared', count: 1, isSelected: false },
    ])
  })

  test('counts inside the chosen project', () => {
    const { steps } = viewPage(prepared, chooseProject(prepared, start, 'Wind B'))
    expect(steps.map(({ count }) => count)).toEqual([1, 0, 0, 1])
  })

  test('counts a question that only a person can answer as nothing prepared', () => {
    const material = materialOf(list, { outcome: 'read', drafts: [askJoris, decideYourself], unlistedCount: 0 })
    const { steps } = viewPage(material, start)
    expect(steps.map(({ count }) => count)).toEqual([3, 0, 1, 2])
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
        kind: 'question',
        id: a,
        wait: { amount: '18', unit: 'days' },
        waitShare: 1,
        question: VISIT,
        person: 'Anna Roth, Solar A',
        status: null,
        note: '',
        label: '18 days. When is the visit? Anna Roth, Solar A.',
        isSelected: true,
      },
      expect.objectContaining({ id: b, wait: { amount: '9', unit: 'days' }, waitShare: 0.5, isSelected: false }),
      expect.objectContaining({ id: c, wait: { amount: '1', unit: 'day' }, waitShare: 1 / 18, person: 'Paul Lind, Wind B' }),
    ])
  })

  test('compare the wait with the longest wait of the whole list, also in a project and after a change', () => {
    const state = chooseProject(plain, answer(fresh, a), 'Wind B')
    expect(questionRows(plain, state).map(({ waitShare }) => waitShare)).toEqual([1 / 18])
  })

  test.each(['2026-11-20', '2026-11-21'])('say that a question of %s is new, without a bar', (day) => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', day))]))
    const view = viewPage(material, open(material))
    expect(view.rows).toMatchObject([{ wait: { amount: 'New', unit: 'today' }, waitShare: 0 }])
    expect(view.question?.wait).toBe('New today')
  })

  test('say what is prepared, with a kind for its colour', () => {
    expect(questionRows(prepared, open(prepared)).map(({ status }) => status)).toEqual([
      { kind: 'ask', label: 'Ask first' },
      { kind: 'reply', label: 'Reply ready' },
      { kind: 'nothing', label: 'Nothing prepared' },
    ])
  })

  test('have a name with every text of the row for people who listen to the page', () => {
    expect(questionRows(prepared, open(prepared))[0]?.label).toBe(
      '18 days. When is the visit? Anna Roth, Solar A. Ask first.',
    )
  })

  test('say in the other views what happened instead of what is prepared', () => {
    const state = changeQuestion(prepared, waitOnTom(open(prepared), a), b, { kind: 'no-reply-needed' })
    expect(viewPage(prepared, chooseView(prepared, state, 'waiting')).rows).toMatchObject([
      { id: a, status: { kind: 'waiting', label: 'Waiting on Tom Falk' } },
    ])
    expect(viewPage(prepared, chooseView(prepared, state, 'cleared')).rows).toMatchObject([
      { id: b, status: { kind: 'cleared', label: 'No reply needed' } },
    ])
  })

  test('show a thread that could not be checked with its subject', () => {
    expect(viewPage(plain, chooseView(plain, fresh, 'not-checked')).rows).toEqual([
      {
        kind: 'question',
        id: 'x',
        wait: null,
        waitShare: 0,
        question: 'Lease',
        person: 'Anna Roth',
        status: { kind: 'check', label: 'Could not be checked' },
        note: '',
        label: 'Lease. Anna Roth. Could not be checked.',
        isSelected: true,
      },
    ])
  })
})

describe('a question that was just marked', () => {
  const idsOf = (state: PageState): string[] => viewPage(plain, state).rows.map(({ id }) => id)

  test.each([a, b, c])('stays in its old place as one line, and the next one opens', (id) => {
    const state = answer(selectRow(fresh, id), id)
    const { rows } = viewPage(plain, state)
    expect(rows.map((row) => row.id)).toEqual([a, b, c])
    expect(rows.filter(({ kind }) => kind === 'changed').map((row) => row.id)).toEqual([id])
    expect(state.selectedId).not.toBe(id)
  })

  test('says what was changed and for whom', () => {
    const text = 'Marked as replied: Anna Roth, Solar A'
    expect(viewPage(plain, answer(fresh, a)).rows[0]).toEqual({ kind: 'changed', id: a, text })
    expect(viewPage(plain, answer(fresh, a)).notice).toEqual({ text })
  })

  test.each([
    [{ kind: 'answered' } as const, 'Marked as replied'],
    [{ kind: 'waiting', on: 'Tom Falk' } as const, 'Marked as asked'],
    [{ kind: 'no-reply-needed' } as const, 'Marked as no reply needed'],
    [{ kind: 'not-a-question' } as const, 'Marked as not a question'],
  ])('with the mark %o says it in plain words', (mark, change) => {
    expect(viewPage(plain, changeQuestion(plain, fresh, a, mark)).notice?.text).toBe(`${change}: Anna Roth, Solar A`)
  })

  test('leaves the list with the next change', () => {
    expect(idsOf(answer(answer(fresh, a), b))).toEqual([b, c])
  })

  test('is a normal row again after undo', () => {
    const undone = undoLastChange(plain, answer(fresh, a))
    expect(viewPage(plain, undone)).toMatchObject({ notice: null, rows: [{ kind: 'question', id: a }, { id: b }, { id: c }] })
  })

  test('stays in the filter that showed it, and is not in a filter that did not', () => {
    const replies = chooseStep(prepared, open(prepared), 'reply')
    const marked = changeQuestion(prepared, replies, b, { kind: 'answered' })
    expect(viewPage(prepared, marked)).toMatchObject({ rows: [{ kind: 'changed', id: b }], empty: null, question: null })
    expect(viewPage(prepared, chooseStep(prepared, marked, 'ask')).rows).toMatchObject([{ kind: 'question', id: a }])
  })

  test('is a normal row in its new view, where the notice still offers undo', () => {
    const view = viewPage(plain, chooseView(plain, answer(fresh, a), 'cleared'))
    expect(view.rows).toMatchObject([{ kind: 'question', id: a }])
    expect(view.notice).not.toBeNull()
  })

  test('leaves one line in the cleared view when it is put back', () => {
    const cleared = chooseView(plain, answer(fresh, a), 'cleared')
    const text = 'Back on the open list: Anna Roth, Solar A'
    expect(viewPage(plain, changeQuestion(plain, cleared, a, null))).toMatchObject({
      rows: [{ kind: 'changed', id: a, text }],
      notice: { text },
    })
  })
})

test('there is no notice before the first change', () => {
  expect(viewPage(plain, fresh).notice).toBeNull()
})

describe('the open question', () => {
  test('says who asked, in which project and on which day', () => {
    expect(viewPage(prepared, open(prepared)).question).toMatchObject({
      id: a,
      title: 'Anna Roth',
      details: 'Solar A, asked on Monday 2 November',
      warning: null,
    })
  })

  test('says how long it waits, and which one waits longest of all open questions', () => {
    const waitOf = (state: PageState) => viewPage(plain, state).question?.wait
    expect(waitOf(fresh)).toBe('Waiting longest: 18 days')
    expect(waitOf(selectRow(fresh, b))).toBe('Waiting 9 days')
    expect(waitOf(chooseProject(plain, fresh, 'Wind B'))).toBe('Waiting 1 day')
    expect(waitOf(answer(fresh, a))).toBe('Waiting longest: 9 days')
  })

  test('says what was marked instead of the wait', () => {
    expect(viewPage(plain, chooseView(plain, answer(fresh, a), 'cleared')).question?.wait).toBe('Replied')
    expect(viewPage(plain, chooseView(plain, waitOnTom(fresh, a), 'waiting')).question?.wait).toBe('Waiting on Tom Falk')
  })

  test('shows only the email with the question, with the question marked', () => {
    expect(viewPage(prepared, open(prepared)).question?.email).toEqual({
      id: 'a-1',
      from: 'Anna Roth',
      details: 'client, anna@client-a.example',
      recipients: 'To Mia Berg, copied Tom Falk',
      sentOn: 'Monday 2 November 2026',
      isOutside: true,
      body: { before: 'Hello Mia,\n', question: VISIT, after: '' },
    })
  })

  test('shows the two messages when someone else must be asked first', () => {
    expect(viewPage(prepared, open(prepared)).question?.prepared).toMatchObject({
      intro: 'Joris Maas plans the visit.',
      cards: [{ step: 'First, ask Joris Maas' }, { step: 'Then, tell Anna Roth' }],
      sources: { label: 'Facts taken from: Visit plan, 4 November' },
    })
  })

  test('shows one message when the reply is ready', () => {
    expect(viewPage(prepared, selectRow(open(prepared), b)).question?.prepared).toMatchObject({
      intro: null,
      cards: [{ kind: 'written-by-ai', step: null, receiver: 'Anna Roth' }],
    })
  })

  test.each([
    ['there is no draft for it', prepared],
    ['the page has no drafts at all', plain],
  ])('shows who gets the reply when %s', (_name, material) => {
    expect(viewPage(material, selectRow(open(material), c)).question?.prepared?.cards).toEqual([
      {
        kind: 'nothing-prepared',
        note: 'Nothing prepared. Write this reply yourself.',
        step: null,
        receiver: 'Paul Lind',
        address: paul.address,
        text: 'No reply was prepared for this question. Read the email and answer it yourself.',
        copyNote: '',
        messageId: null,
        copy: null,
      },
    ])
  })

  test('keeps its messages when it is marked', () => {
    const waiting = chooseView(prepared, waitOnTom(open(prepared), a), 'waiting')
    expect(viewPage(prepared, waiting).question?.prepared?.cards).toHaveLength(2)
    const cleared = chooseView(prepared, answer(open(prepared), c), 'cleared')
    expect(viewPage(prepared, cleared).question?.prepared?.cards).toMatchObject([{ kind: 'nothing-prepared' }])
  })

  test('has the whole conversation behind a button, with the question marked in the right email', () => {
    expect(viewPage(prepared, open(prepared)).question?.conversation).toMatchObject({
      showLabel: 'Show the whole conversation (2 emails)',
      hideLabel: 'Hide the whole conversation (2 emails)',
      isOpenAtFirst: false,
      subject: { before: 'Solar A', question: '', after: '' },
      emails: [
        { from: 'Anna Roth', body: { question: VISIT } },
        {
          from: 'Mia Berg',
          details: 'colleague, mia@firm.example',
          isOutside: false,
          body: { before: 'I will check.', question: '' },
        },
      ],
    })
  })

  test('counts a conversation of one email in the singular', () => {
    const single = makeCase('a', 'direct', 'Solar A', [{ day: '2026-11-02', from: anna, to: [mia], body: VISIT }])
    const material = materialOf(listOf([checked(single)]))
    expect(viewPage(material, open(material)).question?.conversation.showLabel).toBe(
      'Show the whole conversation (1 email)',
    )
  })

  test('marks a question that is only in the subject line', () => {
    const subject = 'Can you send the yield report for Solar A?'
    const material = materialOf(listOf([checked(ask('a', subject, '2026-11-02'), { quote: subject })]))
    const question = viewPage(material, open(material)).question
    expect(question?.conversation.subject).toEqual({ before: '', question: subject, after: '' })
    expect(question?.email?.body.question).toBe('')
  })

  test('marks a question once when the subject repeats it', () => {
    const material = materialOf(listOf([checked(ask('a', VISIT, '2026-11-02'))]))
    const question = viewPage(material, open(material)).question
    expect(question?.conversation.subject.question).toBe('')
    expect(question?.email?.body.question).toBe(VISIT)
  })

  test.each([
    ['unclear', { status: 'unclear' as const }, VISIT, 'It is not clear if this was answered.'],
    ['not in the email', { quote: 'Invented words' }, 'Invented words', 'The email does not contain “Invented words”'],
  ])('says why a person must look when it is %s', (_name, change, question, reason) => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'), change)]))
    const view = viewPage(material, open(material))
    expect(view.rows).toMatchObject([{ question, note: 'Check this', label: expect.stringMatching(/ Check this\.$/) }])
    expect(view.question?.warning).toEqual({ title: 'Check this', text: expect.stringContaining(reason) })
  })

  test('is a thread with all its emails and nothing to clear when it could not be checked', () => {
    const view = viewPage(plain, chooseView(plain, fresh, 'not-checked'))
    expect(view.question).toMatchObject({
      id: 'x',
      wait: null,
      title: 'Lease',
      details: '',
      warning: { title: 'Could not be checked' },
      email: null,
      prepared: null,
      conversation: { isOpenAtFirst: true },
      actions: null,
    })
    expect(view.question?.warning?.text).toContain('stays on the page')
    expect(view.question?.conversation.emails).toHaveLength(2)
  })
})

test.each([
  ['refusal', 'Reason: refusal.'],
  ['The key is missing.', 'Reason: The key is missing.'],
])('the reason "%s" ends with one full stop', (reason, ending) => {
  const material = materialOf(listOf([answeredWith(ask('x', 'Lease', '2026-11-10'), { outcome: 'failed', reason })]))
  const view = viewPage(material, chooseView(material, open(material), 'not-checked'))
  expect(view.question?.warning?.text.endsWith(`works. ${ending}`)).toBe(true)
})

describe('the actions', () => {
  const actionsOf = (state: PageState, material = prepared) => viewPage(material, state).question?.actions
  const labelsOf = (state: PageState) => {
    const actions = actionsOf(state)
    return { main: actions?.main.label, others: actions?.others.map(({ label }) => label) }
  }
  const start = open(prepared)

  test('with a prepared reply say to copy it, send it and mark it as replied', () => {
    expect(actionsOf(selectRow(start, b))).toEqual({
      hint: 'Copy it, send it from your mail, then mark it here.',
      main: { label: 'Mark as replied', action: { kind: 'mark', mark: { kind: 'answered' } }, isStrong: false },
      others: [
        { label: 'No reply needed', action: { kind: 'mark', mark: { kind: 'no-reply-needed' } } },
        { label: 'Not a question', action: { kind: 'mark', mark: { kind: 'not-a-question' } } },
      ],
    })
  })

  test('with nothing prepared make the only big step a strong button', () => {
    expect(actionsOf(selectRow(start, c))).toMatchObject({
      hint: 'Reply in your mail, then mark it here.',
      main: { label: 'Mark as replied', isStrong: true },
      others: [{ label: 'No reply needed' }, { label: 'Not a question' }],
    })
  })

  test('when someone else must be asked, one click sets it to waiting on that person', () => {
    expect(actionsOf(start)).toMatchObject({
      hint: 'Copy both, send them from your mail, then mark it here.',
      main: { label: 'Mark as asked', isStrong: false },
      others: [{ label: 'No reply needed' }, { label: 'Not a question' }],
    })
    const action = actionsOf(start)?.main.action
    expect(action && takeAction(prepared, start, action)).toMatchObject({
      marks: { [a]: { kind: 'waiting', on: 'Joris Maas' } },
      selectedId: b,
    })
  })

  test('when nobody is named who can be asked, the question is marked as replied', () => {
    const onlyAnna = { ...askJoris, messages: askJoris.messages.slice(0, 1) }
    const material = materialOf(list, { outcome: 'read', drafts: [onlyAnna], unlistedCount: 0 })
    expect(actionsOf(open(material), material)).toMatchObject({
      hint: 'Copy it, send it from your mail, then mark it here.',
      main: { label: 'Mark as replied', isStrong: false },
    })
  })

  test('a question that waits can be answered or put back', () => {
    expect(labelsOf(chooseView(prepared, waitOnTom(start, a), 'waiting'))).toEqual({
      main: 'Mark as replied',
      others: ['No reply needed', 'Not a question', 'Put back'],
    })
  })

  test('a cleared question can be put back', () => {
    expect(actionsOf(chooseView(prepared, answer(start, a), 'cleared'))).toEqual({
      hint: 'Is this question still open?',
      main: { label: 'Put back', action: { kind: 'put-back' }, isStrong: false },
      others: [],
    })
  })
})

describe('an empty view says what it means and what to do next', () => {
  const allDone = afterReload([a, b, c].reduce(answer, fresh))
  const follow = (material: PageMaterial, state: PageState): PageState => {
    const place = viewPage(material, state).empty?.action?.place
    return place ? goTo(material, state, place) : state
  }

  test('there is no such text while there are rows', () => {
    expect(viewPage(plain, fresh).empty).toBeNull()
  })

  test('no question with this next step', () => {
    const state = chooseStep(prepared, chooseProject(prepared, open(prepared), 'Wind B'), 'reply')
    expect(viewPage(prepared, state)).toMatchObject({
      summary: '1 question is waiting in Wind B',
      question: null,
      empty: {
        text: 'No reply is ready here. There is still 1 open question without this filter.',
        action: { label: 'Show all open questions' },
      },
    })
    expect(follow(prepared, state)).toMatchObject({ step: 'all', project: 'Wind B', selectedId: c })
  })

  test('every question here has something prepared', () => {
    const material = materialOf(list, { outcome: 'read', drafts: [replyToAnna, askJoris], unlistedCount: 0 })
    const state = chooseStep(material, chooseProject(material, open(material), 'Solar A'), 'nothing')
    expect(viewPage(material, state).empty?.text).toBe(
      'Every question here has something prepared. There are still 2 open questions without this filter.',
    )
  })

  test('nothing left in this project', () => {
    const state = chooseProject(plain, afterReload(answer(fresh, c)), 'Wind B')
    expect(viewPage(plain, state)).toMatchObject({
      summary: 'Nothing is left to answer in Wind B',
      empty: { text: 'Other projects still have 2 open questions.', action: { label: 'Show all projects' } },
    })
    expect(follow(plain, state)).toMatchObject({ project: null, selectedId: a })
  })

  test('nothing left at all, but a thread could not be checked', () => {
    expect(viewPage(plain, allDone)).toMatchObject({
      summary: 'Nothing is left to answer',
      empty: {
        text: '1 thread could not be checked. There may be open questions in it.',
        action: { label: 'Read what could not be checked' },
      },
    })
    expect(follow(plain, allDone)).toMatchObject({ view: 'not-checked', selectedId: 'x' })
  })

  test('nothing left at all, but someone else still has to answer', () => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'))]))
    const [id = ''] = material.list.items.map((item) => item.id)
    const marks = JSON.stringify({ [id]: { kind: 'waiting', on: 'Tom Falk' } })
    const state = openPage(material, { marks, project: null })
    expect(viewPage(material, state).empty).toMatchObject({
      text: '1 question is waiting on someone. Ask again if the answer takes too long.',
      action: { label: 'Show who we are waiting for' },
    })
    expect(follow(material, state)).toMatchObject({ view: 'waiting', selectedId: id })
  })

  test('everything cleared', () => {
    const material = materialOf(listOf([checked(ask('a', 'Solar A', '2026-11-02'))]))
    const [id = ''] = material.list.items.map((item) => item.id)
    const state = openPage(material, { marks: JSON.stringify({ [id]: { kind: 'answered' } }), project: null })
    expect(viewPage(material, state).empty?.text).toBe('You cleared 1 question. If that was a mistake, you can put it back.')
    expect(follow(material, state)).toMatchObject({ view: 'cleared', selectedId: id })
  })

  test('no question found, and a thread that failed does not count as checked', () => {
    const nothing: FinderAnswer = { outcome: 'checked', found: [] }
    const allChecked = materialOf(listOf([answeredWith(ask('a', 'Solar A', '2026-11-02'), nothing)]))
    expect(viewPage(allChecked, open(allChecked))).toMatchObject({
      summary: 'No open questions were found',
      empty: { text: '1 thread was checked. You have nothing to do here.', action: null },
    })
    const partly = materialOf(
      listOf([
        answeredWith(ask('a', 'Solar A', '2026-11-02'), nothing),
        answeredWith(ask('b', 'Solar A', '2026-11-03'), { outcome: 'failed', reason: 'refusal' }),
      ]),
    )
    expect(viewPage(partly, open(partly)).empty?.text).toBe(
      '1 thread could not be checked. There may be open questions in it.',
    )
  })

  test('does not call the mailbox empty when no thread could be checked', () => {
    const broken = materialOf(
      listOf([answeredWith(ask('a', 'Solar A', '2026-11-02'), { outcome: 'failed', reason: 'no key' })]),
    )
    expect(viewPage(broken, open(broken))).toMatchObject({
      summary: 'The emails could not be checked',
      empty: { action: { place: { view: 'not-checked' } } },
    })
  })

  test('nobody to wait for', () => {
    const state = chooseView(plain, fresh, 'waiting')
    expect(viewPage(plain, state)).toMatchObject({
      summary: 'No question is waiting on someone',
      empty: {
        text: 'Questions that you mark as asked move here. They stay until you have the answer.',
        action: { label: 'Show open questions' },
      },
    })
    expect(follow(plain, state)).toMatchObject({ view: 'open', selectedId: a })
  })

  test('nothing cleared yet', () => {
    expect(viewPage(plain, chooseView(plain, fresh, 'cleared'))).toMatchObject({
      summary: 'No question is cleared',
      empty: {
        text: 'Questions that you mark as replied, no reply needed or not a question move here. You can put them back.',
        action: { label: 'Show open questions' },
      },
    })
  })

  test('nothing here in this project, but in another one', () => {
    const state = chooseView(plain, chooseProject(plain, afterReload(answer(fresh, a)), 'Wind B'), 'cleared')
    expect(viewPage(plain, state)).toMatchObject({
      summary: 'No question is cleared in Wind B',
      empty: { text: 'Other projects have 1 question here.', action: { label: 'Show all projects' } },
    })
    expect(follow(plain, state)).toMatchObject({ view: 'cleared', project: null, selectedId: a })
  })
})

describe('the notes', () => {
  test('explain that there are no drafts yet', () => {
    expect(viewPage(plain, fresh).notes).toMatchObject([{ title: 'No drafts yet' }])
    expect(viewPage(prepared, open(prepared)).notes).toEqual([])
  })

  test('say that the drafts are broken, and the list is still complete', () => {
    const view = viewPage({ ...plain, drafts: { outcome: 'broken', reason: 'Not a list' } }, fresh)
    expect(view.notes).toMatchObject([{ title: 'The drafts could not be read' }])
    expect({ ...view, notes: [] }).toEqual({ ...viewPage(plain, fresh), notes: [] })
  })

  test('say when the browser does not save the choices', () => {
    expect(viewPage(prepared, open(prepared), false).notes).toMatchObject([{ title: 'Your choices are not saved' }])
  })

  test('say nothing about drafts when there is no question', () => {
    const empty = materialOf(listOf([answeredWith(ask('a', 'Solar A', '2026-11-02'), { outcome: 'checked', found: [] })]))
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
  expect(viewPage(plain, fresh).notes).toMatchObject([{ text: expect.stringContaining('npm run agent') }])
  expect(viewPage(materialOf({ ...list, isOwnMail: true }), fresh).notes).toEqual([])
})
