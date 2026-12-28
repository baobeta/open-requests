import { describe, expect, test } from 'vite-plus/test'
import type { NextStep } from './draft.ts'
import type { ListItem } from './list.ts'
import type { Thread } from './mail.ts'
import type { SavedMark } from './markChange.ts'
import type { Mark } from './marks.ts'
import { adoptAnswer, adoptLoadedMarks, chooseMarkToSend } from './pageMarks.ts'
import type { PageDraft } from './pageDrafts.ts'
import {
  adoptList,
  adoptMarks,
  changeQuestion,
  chooseMarksForBrowser,
  chooseMine,
  chooseProject,
  chooseStep,
  chooseView,
  closeQuestion,
  dismissNewQuestions,
  dismissNotice,
  fitToScreen,
  goTo,
  openPage,
  rememberCopy,
  savePerson,
  searchFor,
  selectRow,
  showNewQuestion,
  showQuestion,
  startNaming,
  stopNaming,
  takeAction,
  undoLastChange,
  visibleRowIds,
  type PageContext,
  type PageState,
  type SavedChoices,
} from './pageState.ts'

const item = (id: string, project: string, daysWaiting: number): ListItem => ({
  id,
  threadId: `thread-${id}`,
  emailId: `email-${id}`,
  project,
  askedBy: 'Anna Roth',
  quote: `Question ${id}?`,
  daysWaiting,
  needsPersonToCheck: false,
  isConfirmed: true,
})

const draft = (requestId: string, nextStep: NextStep): PageDraft => ({
  requestId,
  nextStep,
  messages: [],
  sources: [],
  reason: 'It is known',
})

const thread = (id: string, name: string, subject: string): Thread => ({
  id,
  emails: [
    {
      id: `email-${id}`,
      sentAt: '2026-11-12T09:00:00.000Z',
      from: { name, address: 'someone@client-a.example' },
      to: [],
      cc: [],
      subject,
      body: 'Hello',
    },
  ],
})

const wide: PageContext = {
  list: {
    items: [item('a1', 'Solar A', 9), item('a2', 'Solar A', 3), item('b1', 'Wind B', 20), item('b2', 'Wind B', 1)],
    notChecked: [
      { id: 'thread-x', threadId: 'thread-x', subject: 'Lease', reason: 'refusal' },
      { id: 'thread-y', threadId: 'thread-y', subject: 'Fence', reason: 'refusal' },
    ],
    threads: [
      thread('thread-a1', 'Anna Roth', 'Crane road'),
      thread('thread-b2', 'Paul Brandt', 'Crane plan'),
      thread('thread-y', 'Eva Keller', 'Fence'),
    ],
  },
  drafts: {
    outcome: 'read',
    drafts: [draft('b1', 'ask'), draft('a1', 'reply'), draft('a2', 'reply')],
    unlistedCount: 0,
  },
  isWide: true,
}
const phone: PageContext = { ...wide, isWide: false }

const answered: Mark = { kind: 'answered' }
const waiting: Mark = { kind: 'waiting', on: 'Tom Falk' }
const save = (saved: Mark | null, version = 1): SavedMark => ({
  mark: saved,
  version,
  changedAt: '2026-11-12T09:00:00.000Z',
})
const nothingSaved: SavedChoices = { marks: { outcome: 'read', marks: {} }, marksInBrowser: null, project: null }

const fresh = openPage(wide, nothingSaved)
const freshOnPhone = openPage(phone, nothingSaved)
const mark = (state: PageState, id: string, change: Mark | null = answered): PageState =>
  changeQuestion(wide, selectRow(state, id), id, change)

describe('opening the page', () => {
  test('shows all open questions, the longest wait first', () => {
    expect(visibleRowIds(wide, fresh)).toEqual(['b1', 'a1', 'a2', 'b2'])
  })

  test('opens the first question on a wide screen and none on a phone', () => {
    expect(fresh.selectedId).toBe('b1')
    expect(freshOnPhone.selectedId).toBeNull()
  })

  test('uses the choices saved by the page before', () => {
    const marks = { outcome: 'read' as const, marks: { a1: save(answered) } }
    const state = openPage(wide, { ...nothingSaved, marks, project: 'Solar A' })
    expect(state).toMatchObject({ view: 'open', marks: { a1: answered }, project: 'Solar A', selectedId: 'a2' })
  })

  test('shows all projects when the saved project is gone', () => {
    expect(openPage(wide, { ...nothingSaved, project: 'Old project' }).project).toBeNull()
  })

  test('a list without questions opens nothing', () => {
    const empty = { ...wide, list: { items: [], notChecked: [], threads: [] } }
    expect(openPage(empty, nothingSaved).selectedId).toBeNull()
  })
})

describe('a new screen size', () => {
  test('opens the first question when there is room for it', () => {
    expect(fitToScreen(wide, freshOnPhone).selectedId).toBe('b1')
  })

  test('keeps the question that is open', () => {
    expect(fitToScreen(phone, selectRow(fresh, 'a1')).selectedId).toBe('a1')
    expect(fitToScreen(wide, selectRow(freshOnPhone, 'a1')).selectedId).toBe('a1')
  })
})

describe('views and filters', () => {
  const sorted = mark(mark(fresh, 'a1', waiting), 'b2')

  test('every question is in exactly one view', () => {
    expect(visibleRowIds(wide, sorted)).toEqual(['b1', 'a2'])
    expect(visibleRowIds(wide, chooseView(wide, sorted, 'waiting'))).toEqual(['a1'])
    expect(visibleRowIds(wide, chooseView(wide, sorted, 'cleared'))).toEqual(['b2'])
    expect(visibleRowIds(wide, chooseView(wide, sorted, 'not-checked'))).toEqual(['thread-x', 'thread-y'])
  })

  test('another view opens its first question on a wide screen and only shows the list on a phone', () => {
    expect(chooseView(wide, sorted, 'waiting').selectedId).toBe('a1')
    expect(chooseView(wide, sorted, 'not-checked').selectedId).toBe('thread-x')
    expect(chooseView(phone, sorted, 'waiting').selectedId).toBeNull()
  })

  test('the filter shows one next step', () => {
    const state = chooseStep(wide, fresh, 'reply')
    expect(visibleRowIds(wide, state)).toEqual(['a1', 'a2'])
    expect(state.selectedId).toBe('a1')
    expect(visibleRowIds(wide, chooseStep(wide, state, 'all'))).toHaveLength(4)
  })

  test('the filter hides nothing in the other views and is still set when the person comes back', () => {
    const elsewhere = chooseView(wide, chooseStep(wide, sorted, 'reply'), 'cleared')
    expect(visibleRowIds(wide, elsewhere)).toEqual(['b2'])
    expect(visibleRowIds(wide, chooseView(wide, elsewhere, 'open'))).toEqual(['a2'])
  })

  test('a question stays open when it is still in the list, and else the first one opens', () => {
    const selected = selectRow(fresh, 'a2')
    expect(chooseProject(wide, selected, 'Solar A').selectedId).toBe('a2')
    expect(chooseStep(wide, selected, 'reply').selectedId).toBe('a2')
    expect(chooseProject(wide, selected, 'Wind B').selectedId).toBe('b1')
  })

  test('choosing a project leaves the threads that could not be checked, because they have no project', () => {
    const unchecked = chooseView(wide, fresh, 'not-checked')
    expect(chooseProject(wide, unchecked, 'Solar A')).toMatchObject({
      view: 'open',
      project: 'Solar A',
      selectedId: 'a1',
    })
  })

  test('several choices can change at once', () => {
    const narrow = chooseStep(wide, chooseProject(wide, fresh, 'Solar A'), 'person')
    expect(narrow.selectedId).toBeNull()
    expect(goTo(wide, narrow, { project: null, step: 'all' })).toMatchObject({
      project: null,
      step: 'all',
      selectedId: 'b1',
    })
  })
})

describe('after a change the next question opens', () => {
  test.each([
    ['answered', answered],
    ['waiting on someone', waiting],
    ['not a question', { kind: 'not-a-question' } as const],
  ])('when it is %s', (_name, change) => {
    expect(mark(fresh, 'b1', change)).toMatchObject({ view: 'open', marks: { b1: change }, selectedId: 'a1' })
  })

  test('also on a phone, when one was open', () => {
    expect(changeQuestion(phone, selectRow(freshOnPhone, 'b1'), 'b1', answered).selectedId).toBe('a1')
  })

  test('and it is the first one again after the last', () => {
    expect(mark(fresh, 'b2').selectedId).toBe('b1')
  })

  test('inside the chosen project and the chosen next step', () => {
    expect(mark(chooseProject(wide, fresh, 'Wind B'), 'b1').selectedId).toBe('b2')
    expect(mark(chooseStep(wide, fresh, 'reply'), 'a2').selectedId).toBe('a1')
  })

  test('inside the present view', () => {
    const waitingView = chooseView(wide, mark(mark(fresh, 'b1', waiting), 'a1', waiting), 'waiting')
    expect(mark(waitingView, 'b1')).toMatchObject({ view: 'waiting', selectedId: 'a1' })
    expect(mark(waitingView, 'b1', null)).toMatchObject({ view: 'waiting', marks: { a1: waiting }, selectedId: 'a1' })
  })

  test('and none when nothing is left', () => {
    const state = ['b1', 'b2', 'a1', 'a2'].reduce((current, id) => mark(current, id), fresh)
    expect(state.selectedId).toBeNull()
  })
})

describe('the actions of the open question', () => {
  test('mark it or put it back', () => {
    const cleared = takeAction(wide, fresh, { kind: 'mark', mark: answered })
    expect(cleared).toMatchObject({ marks: { b1: answered }, selectedId: 'a1' })
    const clearedView = chooseView(wide, cleared, 'cleared')
    expect(takeAction(wide, clearedView, { kind: 'put-back' }).marks).toEqual({})
  })

  test('ask for a name', () => {
    expect(takeAction(wide, fresh, { kind: 'name-person' })).toEqual({ ...fresh, isNaming: true })
  })

  test('do nothing without an open question', () => {
    expect(takeAction(phone, freshOnPhone, { kind: 'mark', mark: answered })).toEqual(freshOnPhone)
  })
})

describe('naming the person', () => {
  const waitingView = chooseView(wide, mark(fresh, 'b1', waiting), 'waiting')

  test('saves the name without extra spaces and closes the form', () => {
    const state = savePerson(wide, startNaming(fresh), '  Lea   Winter ')
    expect(state).toMatchObject({ marks: { b1: { kind: 'waiting', on: 'Lea Winter' } }, isNaming: false })
  })

  test('changing the name keeps the question open on the screen', () => {
    expect(savePerson(wide, startNaming(waitingView), 'Grid Desk')).toMatchObject({
      marks: { b1: { kind: 'waiting', on: 'Grid Desk' } },
      selectedId: 'b1',
      isNaming: false,
    })
  })

  test('saving the same name changes nothing, so undo still belongs to the last real change', () => {
    expect(savePerson(wide, startNaming(waitingView), 'Tom Falk')).toEqual(waitingView)
  })

  test('undo closes the form, so an old name cannot be saved again', () => {
    const changed = savePerson(wide, startNaming(waitingView), 'Lea Winter')
    expect(undoLastChange(wide, startNaming(changed))).toMatchObject({ marks: { b1: waiting }, isNaming: false })
  })

  test('cancelling the form or opening another question closes the form', () => {
    expect(stopNaming(startNaming(fresh))).toEqual(fresh)
    expect(selectRow(startNaming(fresh), 'a1').isNaming).toBe(false)
  })
})

describe('a name that is missing', () => {
  const askedForName = startNaming(fresh)

  test.each(['', '   '])('keeps the form open and says so for “%s”', (writtenName) => {
    expect(savePerson(wide, askedForName, writtenName)).toEqual({ ...askedForName, isNameMissing: true })
  })

  test('is forgotten when the form opens again', () => {
    expect(startNaming(stopNaming(savePerson(wide, askedForName, ' ')))).toEqual(askedForName)
  })
})

describe('undo', () => {
  test('brings the question back and opens it', () => {
    expect(undoLastChange(wide, mark(fresh, 'b1'))).toMatchObject({
      view: 'open',
      marks: {},
      selectedId: 'b1',
      changes: [],
    })
  })

  test('goes back step by step, also through several changes of one question', () => {
    const changed = ['b1', 'a1'].reduce((state, id) => mark(state, id), fresh)
    const twice = mark(chooseView(wide, changed, 'cleared'), 'a1', waiting)
    const once = undoLastChange(wide, twice)
    expect(once).toMatchObject({ marks: { b1: answered, a1: answered }, selectedId: 'a1' })
    const second = undoLastChange(wide, once)
    expect(second).toMatchObject({ marks: { b1: answered }, selectedId: 'a1' })
    expect(undoLastChange(wide, second)).toMatchObject({ marks: {}, selectedId: 'b1', changes: [] })
  })

  test('returns to the person it was waiting on', () => {
    const cleared = mark(chooseView(wide, mark(fresh, 'b1', waiting), 'waiting'), 'b1')
    expect(undoLastChange(wide, chooseView(wide, cleared, 'open'))).toMatchObject({
      view: 'waiting',
      marks: { b1: waiting },
      selectedId: 'b1',
    })
  })

  test('returns to the cleared questions after putting one back', () => {
    const putBack = mark(chooseView(wide, mark(fresh, 'b1'), 'cleared'), 'b1', null)
    expect(undoLastChange(wide, putBack)).toMatchObject({ view: 'cleared', marks: { b1: answered }, selectedId: 'b1' })
  })

  test('goes to all projects when the question is outside the chosen project, never to one that was not chosen', () => {
    const cleared = mark(chooseProject(wide, fresh, 'Solar A'), 'a1')
    const elsewhere = chooseStep(wide, chooseProject(wide, cleared, 'Wind B'), 'person')
    const undone = undoLastChange(wide, elsewhere)
    expect(undone).toMatchObject({ project: null, step: 'all', selectedId: 'a1' })
    expect(visibleRowIds(wide, undone)).toContain('a1')
  })

  test.each([null, 'Solar A'])('keeps the project %s and the filter when they show the question', (project) => {
    const cleared = mark(chooseStep(wide, chooseProject(wide, fresh, project), 'reply'), 'a1')
    expect(undoLastChange(wide, cleared)).toMatchObject({ project, step: 'reply', selectedId: 'a1' })
  })

  test('without a change does nothing', () => {
    expect(undoLastChange(wide, fresh)).toEqual(fresh)
  })

  test('stays possible while the person looks at other questions', () => {
    const elsewhere = chooseView(wide, selectRow(mark(fresh, 'b1'), 'a2'), 'cleared')
    expect(elsewhere.changes).toEqual([{ itemId: 'b1', previousMark: null }])
    expect(dismissNotice(elsewhere)).toEqual({ ...elsewhere, changes: [] })
  })
})

describe('closing the question', () => {
  test('goes back to the list on a phone and keeps the marks', () => {
    const state = changeQuestion(phone, selectRow(freshOnPhone, 'b1'), 'b1', answered)
    expect(closeQuestion(phone, state)).toEqual({ ...state, selectedId: null })
  })

  test('does nothing on a wide screen, which never shows an empty place', () => {
    expect(closeQuestion(wide, fresh)).toEqual(fresh)
  })
})

describe('marks of other people', () => {
  const loadInto = (state: PageState, marks: Record<string, SavedMark>): PageState =>
    adoptMarks(wide, state, adoptLoadedMarks(state, { outcome: 'read', marks }))
  const answerWith = (state: PageState, outcome: 'saved' | 'conflict', saved: SavedMark): PageState => {
    const sent = chooseMarkToSend(state)
    if (!sent) throw new Error('Nothing to send')
    return adoptMarks(wide, state, adoptAnswer(state, sent, { outcome, saved }))
  }

  test('are shown here, and the question that is open stays open', () => {
    const state = loadInto(fresh, { a1: save(answered) })
    expect(state).toMatchObject({ marks: { a1: answered }, selectedId: 'b1', isChangedByOthers: false })
  })

  test('keep the person at the open question also when it leaves the list, until the person goes on', () => {
    const state = loadInto(fresh, { b1: save(answered) })
    expect(state).toMatchObject({ marks: { b1: answered }, selectedId: 'b1', isChangedByOthers: true })
    expect(visibleRowIds(wide, state)).not.toContain('b1')
    const loadedAgain = loadInto(state, { b1: save(answered), a2: save(answered) })
    expect(loadedAgain).toMatchObject({ selectedId: 'b1', isChangedByOthers: true })
    expect(fitToScreen(phone, state).selectedId).toBe('b1')
    for (const next of [selectRow(state, 'a1'), chooseView(wide, state, 'waiting'), mark(state, 'b1', waiting)])
      expect(next.isChangedByOthers).toBe(false)
    expect(chooseProject(wide, state, 'Solar A').selectedId).toBe('a1')
  })

  test('do not close the form in which the person writes a name', () => {
    expect(loadInto(startNaming(fresh), { b1: save(answered) })).toMatchObject({ selectedId: 'b1', isNaming: true })
  })

  test('are not told twice when the person must choose between both marks', () => {
    const naming = changeQuestion(wide, chooseView(wide, loadInto(fresh, { b1: save(waiting) }), 'waiting'), 'b1', {
      kind: 'waiting',
      on: 'Eva Lund',
    })
    const late = answerWith(naming, 'conflict', save({ kind: 'waiting', on: 'Paul Lind' }, 2))
    expect(late).toMatchObject({ selectedId: 'b1', conflicts: [{ itemId: 'b1' }], isChangedByOthers: false })
  })

  test('do not take away undo, except for the question they changed', () => {
    const state = mark(answerWith(mark(fresh, 'b1'), 'saved', save(answered)), 'a2')
    const [changeOfB1, changeOfA2] = state.changes
    expect(loadInto(state, { a1: save(answered) }).changes).toEqual([changeOfB1, changeOfA2])
    expect(loadInto(state, { b1: save(waiting, 2) }).changes).toEqual([changeOfA2])
  })

  test('that are the same as here change nothing', () => {
    const state = loadInto(fresh, { a1: save(answered) })
    expect(loadInto(state, { a1: save(answered) })).toBe(state)
  })

  test('win when they were first, until the person uses the own mark', () => {
    const late = answerWith(mark(fresh, 'b1'), 'conflict', save(waiting))
    expect(late).toMatchObject({ marks: { b1: waiting }, selectedId: 'a1', changes: [] })
    const mine = chooseMine(wide, late)
    expect(mine).toMatchObject({ marks: { b1: answered }, conflicts: [], selectedId: 'a1' })
    expect(undoLastChange(wide, mine).marks).toEqual({ b1: waiting })
  })

  test('using the own mark does nothing when nobody else was first', () => {
    expect(chooseMine(wide, fresh)).toBe(fresh)
  })

  test('meet the marks that an older page left in the browser, which stay there until they are saved', () => {
    const marksInBrowser = JSON.stringify({ a1: answered })
    const state = openPage(wide, { ...nothingSaved, marksInBrowser })
    expect(state).toMatchObject({ marks: { a1: answered }, changes: [] })
    expect(chooseMarksForBrowser(wide, state, marksInBrowser)).toBe(marksInBrowser)
    const saved = answerWith(state, 'saved', save(answered))
    expect(chooseMarksForBrowser(wide, saved, marksInBrowser)).toBeNull()
  })
})

describe('copying a draft', () => {
  const copied = { requestId: 'b1', messageId: 'answer' as const, part: 'text' as const, outcome: 'copied' as const }

  test('is remembered for each message and does not clear the question', () => {
    const second = { ...copied, messageId: 'question' as const }
    const state = rememberCopy(rememberCopy(fresh, copied), second)
    expect(state).toEqual({ ...fresh, copyResults: [copied, second] })
  })

  test('shows only the last result for the same message', () => {
    const failed = { ...copied, outcome: 'failed' as const }
    expect(rememberCopy(rememberCopy(fresh, failed), copied).copyResults).toEqual([copied])
  })

  test('is remembered beside the copied address of the same message', () => {
    const address = { ...copied, part: 'address' as const }
    expect(rememberCopy(rememberCopy(fresh, address), copied).copyResults).toEqual([address, copied])
  })

  test('is ignored when another question was opened in the meantime', () => {
    expect(rememberCopy(selectRow(fresh, 'a1'), copied).copyResults).toEqual([])
  })

  test('is forgotten when another question opens, but not when the same one is chosen again', () => {
    const state = rememberCopy(fresh, copied)
    expect(selectRow(state, 'b1')).toEqual(state)
    expect(selectRow(state, 'a1').copyResults).toEqual([])
    expect(mark(state, 'b1').copyResults).toEqual([])
  })
})

describe('a new list while the page is open', () => {
  const withNewQuestion: PageContext = {
    ...wide,
    list: { ...wide.list, items: [...wide.list.items.filter(({ id }) => id !== 'b1'), item('c1', 'Solar A', 30)] },
  }
  const noMarks = { outcome: 'read', marks: {} } as const

  test('keeps the open question, the chosen place and the choices of the person', () => {
    const before = chooseProject(wide, mark(selectRow(fresh, 'a2'), 'a1'), 'Solar A')
    const after = adoptList(withNewQuestion, before, noMarks)
    expect(after).toMatchObject({ selectedId: before.selectedId, project: 'Solar A', marks: { a1: answered } })
    expect(visibleRowIds(withNewQuestion, after)).toEqual(['c1', 'a2'])
  })

  test('closes a question that is not in it any more, also when somebody else changed it', () => {
    const open = selectRow(fresh, 'b1')
    expect(adoptList(withNewQuestion, open, noMarks).selectedId).toBe('c1')
    expect(adoptList(withNewQuestion, { ...open, isChangedByOthers: true }, noMarks).selectedId).toBe('c1')
    expect(adoptList({ ...withNewQuestion, isWide: false }, open, noMarks).selectedId).toBeNull()
  })

  test('forgets the changes of questions that are gone, so undo never stops at one of them', () => {
    const before = mark(mark(fresh, 'a1'), 'b1')
    const after = adoptList(withNewQuestion, before, noMarks)
    expect(after.changes).toEqual([{ itemId: 'a1', previousMark: null }])
  })

  test('brings the saved choices with it', () => {
    const after = adoptList(withNewQuestion, fresh, { outcome: 'read', marks: { c1: save(waiting) } })
    expect(after.marks).toEqual({ c1: waiting })
  })
})

describe('questions that arrive while the page is open', () => {
  const withMore = (...ids: string[]): PageContext => ({
    ...wide,
    list: { ...wide.list, items: [...wide.list.items, ...ids.map((id) => item(id, 'Wind B', id === 'n2' ? 2 : 0))] },
  })
  const noMarks = { outcome: 'read', marks: {} } as const
  const oneNew = adoptList(withMore('n1'), fresh, noMarks)
  const twoNew = adoptList(withMore('n1', 'n2'), oneNew, noMarks)

  test('are none on a fresh page or after a list without a new one', () => {
    expect(fresh.newQuestionIds).toEqual([])
    expect(adoptList(wide, fresh, noMarks).newQuestionIds).toEqual([])
  })

  test('are remembered while the open question stays', () => {
    expect(oneNew).toMatchObject({ newQuestionIds: ['n1'], selectedId: fresh.selectedId })
    expect(twoNew.newQuestionIds).toEqual(['n1', 'n2'])
    expect(adoptList(withMore('n1', 'n2'), twoNew, noMarks).newQuestionIds).toEqual(['n1', 'n2'])
  })

  test('are shown one by one, the longest wait first, also when a filter hides them', () => {
    const elsewhere = chooseProject(withMore('n1', 'n2'), twoNew, 'Solar A')
    const first = showNewQuestion(withMore('n1', 'n2'), elsewhere)
    expect(first).toMatchObject({ selectedId: 'n2', project: null, newQuestionIds: ['n1'] })
    const second = showNewQuestion(withMore('n1', 'n2'), first)
    expect(second).toMatchObject({ selectedId: 'n1', newQuestionIds: [] })
    expect(showNewQuestion(withMore('n1', 'n2'), second)).toBe(second)
  })

  test('are not new any more once the person opened them', () => {
    expect(selectRow(oneNew, 'n1').newQuestionIds).toEqual([])
    const onlyNew: PageContext = { ...wide, list: { ...wide.list, items: [item('n1', 'Wind B', 0)] } }
    expect(adoptList(onlyNew, fresh, noMarks)).toMatchObject({ selectedId: 'n1', newQuestionIds: [] })
  })

  test('are not counted when somebody else already answered them', () => {
    const marked = { outcome: 'read', marks: { n1: save(answered) } } as const
    expect(adoptList(withMore('n1'), fresh, marked).newQuestionIds).toEqual([])
    expect(
      showNewQuestion(withMore('n1'), adoptMarks(withMore('n1'), oneNew, adoptLoadedMarks(oneNew, marked))),
    ).toMatchObject({
      selectedId: fresh.selectedId,
    })
  })

  test('are forgotten when the person hides the note, and when they leave the list', () => {
    const hidden = dismissNewQuestions(twoNew)
    expect(hidden).toEqual({ ...twoNew, newQuestionIds: [] })
    expect(adoptList(withMore('n1', 'n2'), hidden, noMarks).newQuestionIds).toEqual([])
    expect(adoptList(withMore('n2'), twoNew, noMarks).newQuestionIds).toEqual(['n2'])
  })

  test('are not new when they were on the page before', () => {
    const without = adoptList({ ...wide, list: { ...wide.list, items: wide.list.items.slice(1) } }, fresh, noMarks)
    expect(adoptList(wide, without, noMarks).newQuestionIds).toEqual([])
  })
})

describe('going to another question of the same conversation', () => {
  test('opens it in the list where the person is', () => {
    expect(showQuestion(wide, fresh, 'a2')).toMatchObject({ view: 'open', step: 'all', selectedId: 'a2' })
  })

  test('drops the filter only when it would hide the question', () => {
    const replies = chooseStep(wide, fresh, 'reply')
    expect(showQuestion(wide, replies, 'a2')).toMatchObject({ step: 'reply', selectedId: 'a2' })
    expect(showQuestion(wide, replies, 'b1')).toMatchObject({ step: 'all', selectedId: 'b1' })
  })

  test('leaves the cleared list, because the question is open', () => {
    const cleared = chooseView(wide, mark(fresh, 'a1'), 'cleared')
    expect(showQuestion(wide, cleared, 'a2')).toMatchObject({ view: 'open', selectedId: 'a2' })
  })

  test('does nothing for a question that is gone', () => {
    expect(showQuestion(wide, fresh, 'gone')).toBe(fresh)
  })
})

describe('searching', () => {
  test('shows only the questions with these words, and opens the first of them', () => {
    const found = searchFor(wide, fresh, 'crane anna')
    expect(visibleRowIds(wide, found)).toEqual(['a1', 'b2'])
    expect(found.selectedId).toBe('a1')
  })

  test('also looks at the subject of the email', () => {
    expect(visibleRowIds(wide, searchFor(wide, fresh, 'plan'))).toEqual(['b2'])
  })

  test('finds a conversation that could not be checked by its sender or subject', () => {
    const unchecked = chooseView(wide, fresh, 'not-checked')
    expect(visibleRowIds(wide, searchFor(wide, unchecked, 'keller'))).toEqual(['thread-y'])
    expect(visibleRowIds(wide, searchFor(wide, unchecked, 'lease'))).toEqual(['thread-x'])
  })

  test('goes on in the next list, because the words are still in the field', () => {
    const cleared = chooseView(wide, searchFor(wide, mark(fresh, 'a1'), 'a1'), 'cleared')
    expect(cleared.search).toBe('a1')
    expect(visibleRowIds(wide, cleared)).toEqual(['a1'])
  })

  test('ends when it would hide a question that comes back with undo', () => {
    const searched = searchFor(wide, mark(fresh, 'a1'), 'b1')
    expect(undoLastChange(wide, searched)).toMatchObject({ search: '', selectedId: 'a1' })
    expect(undoLastChange(wide, searchFor(wide, mark(fresh, 'a1'), 'road'))).toMatchObject({
      search: 'road',
      selectedId: 'a1',
    })
  })
})

describe('a conversation that could not be checked', () => {
  const read: Mark = { kind: 'no-reply-needed' }
  const unchecked = chooseView(wide, fresh, 'not-checked')
  const readFirst = takeAction(wide, unchecked, { kind: 'mark', mark: read })

  test('moves to the cleared list after reading, and the next one opens', () => {
    expect(visibleRowIds(wide, readFirst)).toEqual(['thread-y'])
    expect(readFirst.selectedId).toBe('thread-y')
    expect(visibleRowIds(wide, chooseView(wide, readFirst, 'cleared'))).toEqual(['thread-x'])
  })

  test('comes back with undo, also after the person went to another list', () => {
    expect(undoLastChange(wide, chooseView(wide, readFirst, 'open'))).toMatchObject({
      view: 'not-checked',
      selectedId: 'thread-x',
      marks: {},
    })
  })

  test('can be put back from the cleared list', () => {
    const cleared = chooseView(wide, readFirst, 'cleared')
    const back = takeAction(wide, cleared, { kind: 'put-back' })
    expect(visibleRowIds(wide, chooseView(wide, back, 'not-checked'))).toEqual(['thread-x', 'thread-y'])
  })

  test('stands between the cleared questions, the newest change first', () => {
    const marks = { a1: save(answered), 'thread-x': { ...save(read), changedAt: '2026-11-13T09:00:00.000Z' } }
    const state = openPage(wide, { ...nothingSaved, marks: { outcome: 'read', marks } })
    expect(visibleRowIds(wide, chooseView(wide, state, 'cleared'))).toEqual(['thread-x', 'a1'])
  })

  test('belongs to no project, so a project does not show it as cleared', () => {
    const cleared = chooseView(wide, chooseProject(wide, readFirst, 'Solar A'), 'cleared')
    expect(visibleRowIds(wide, cleared)).toEqual([])
  })
})
