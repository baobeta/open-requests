import { describe, expect, test } from 'vitest'
import type { ListItem } from './list.ts'
import type { Mark } from './marks.ts'
import {
  adoptSavedMarks,
  changeQuestion,
  chooseProject,
  closeThread,
  dismissNotice,
  openPage,
  rememberCopy,
  selectRow,
  startNaming,
  stopNaming,
  undoLastChange,
  visibleItems,
  type PageState,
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

const list = {
  items: [item('a1', 'Solar A', 9), item('a2', 'Solar A', 3), item('b1', 'Wind B', 20), item('b2', 'Wind B', 1)],
  notChecked: [{ threadId: 'thread-x', subject: 'Lease', reason: 'refusal' }],
}
const answered: Mark = { kind: 'answered' }
const waiting: Mark = { kind: 'waiting', on: 'Tom Falk' }

const fresh = openPage(list, { marks: null, project: null })
const mark = (state: PageState, id: string, change: Mark | null = answered): PageState =>
  changeQuestion(list, state, id, change)

test('puts the project with the longest wait first', () => {
  expect(visibleItems(list, fresh).open.map(({ id }) => id)).toEqual(['b1', 'b2', 'a1', 'a2'])
})

test('opens with the saved marks and project', () => {
  const state = openPage(list, { marks: JSON.stringify({ a1: answered }), project: 'Solar A' })
  expect(state).toMatchObject({ marks: { a1: answered }, project: 'Solar A', selectedId: null })
})

test('shows all projects when the saved project is gone', () => {
  expect(openPage(list, { marks: null, project: 'Old project' }).project).toBeNull()
})

test('clearing a question selects the next one in the list', () => {
  const state = mark(selectRow(fresh, 'b1'), 'b1')
  expect(state).toMatchObject({ marks: { b1: answered }, selectedId: 'b2' })
  expect(mark(state, 'b2').selectedId).toBe('a1')
})

test('clearing the last question in the list goes back to the first one left', () => {
  expect(mark(selectRow(fresh, 'a2'), 'a2').selectedId).toBe('b1')
})

test('clearing the only question left closes the thread', () => {
  const state = ['b1', 'b2', 'a1', 'a2'].reduce((current, id) => mark(current, id), fresh)
  expect(state.selectedId).toBeNull()
})

test.each([
  ['cleared', answered],
  ['waiting on someone', waiting],
])('projects keep their place while questions are %s, until the page is loaded again', (_name, change) => {
  const projectsOnPage = (state: PageState) => [...new Set(visibleItems(list, state).open.map(({ project }) => project))]
  const state = mark(selectRow(fresh, 'b1'), 'b1', change)
  expect(projectsOnPage(state)).toEqual(['Wind B', 'Solar A'])
  expect(projectsOnPage(undoLastChange(list, state))).toEqual(['Wind B', 'Solar A'])
  expect(projectsOnPage(openPage(list, { marks: JSON.stringify(state.marks), project: null }))).toEqual([
    'Solar A',
    'Wind B',
  ])
})

test('the next question stays inside the chosen project', () => {
  const state = chooseProject(list, fresh, 'Solar A')
  expect(mark(selectRow(state, 'a2'), 'a2').selectedId).toBe('a1')
})

test('clearing a question that waits on someone goes to the next one that waits', () => {
  const state = mark(mark(fresh, 'b1', waiting), 'a1', waiting)
  expect(mark(selectRow(state, 'b1'), 'b1').selectedId).toBe('a1')
})

test('changing the person keeps the question open on the screen', () => {
  const state = selectRow(mark(fresh, 'b1', waiting), 'b1')
  expect(mark(state, 'b1', { kind: 'waiting', on: 'Grid Desk' }).selectedId).toBe('b1')
})

test('saving a changed name closes the form', () => {
  const naming = startNaming(selectRow(mark(fresh, 'b1', waiting), 'b1'))
  expect(naming).toMatchObject({ selectedId: 'b1', isNaming: true })
  expect(mark(naming, 'b1', { kind: 'waiting', on: 'Lea Winter' })).toMatchObject({ selectedId: 'b1', isNaming: false })
})

test('undo closes the form, so an old name cannot be saved again', () => {
  const changed = mark(mark(fresh, 'b1', waiting), 'b1', { kind: 'waiting', on: 'Lea Winter' })
  expect(undoLastChange(list, startNaming(changed))).toMatchObject({ marks: { b1: waiting }, isNaming: false })
})

test('cancelling the form or opening another question closes the form', () => {
  const naming = startNaming(selectRow(fresh, 'b1'))
  expect(stopNaming(naming)).toEqual(selectRow(fresh, 'b1'))
  expect(selectRow(naming, 'a1').isNaming).toBe(false)
})

test('undo brings the question back and opens it', () => {
  const state = undoLastChange(list, mark(selectRow(fresh, 'b1'), 'b1'))
  expect(state).toMatchObject({ marks: {}, selectedId: 'b1', lastChange: null })
})

test('undo returns to the person it was waiting on', () => {
  const state = mark(mark(fresh, 'b1', waiting), 'b1')
  expect(undoLastChange(list, state).marks).toEqual({ b1: waiting })
})

test('undo goes to the project of the question, so the result is visible', () => {
  const cleared = mark(chooseProject(list, fresh, 'Solar A'), 'a1')
  const undone = undoLastChange(list, chooseProject(list, cleared, 'Wind B'))
  expect(undone).toMatchObject({ marks: {}, project: 'Solar A', selectedId: 'a1' })
})

test.each([null, 'Solar A'])('undo keeps the chosen project %s when it contains the question', (project) => {
  const cleared = mark(chooseProject(list, fresh, project), 'a1')
  expect(undoLastChange(list, cleared).project).toBe(project)
})

test('undo without a change does nothing', () => {
  expect(undoLastChange(list, fresh)).toEqual(fresh)
})

test('putting a cleared question back opens it, and that can be undone too', () => {
  const state = mark(mark(fresh, 'b1'), 'b1', null)
  expect(state).toMatchObject({ marks: {}, selectedId: 'b1' })
  expect(undoLastChange(list, state)).toMatchObject({ marks: { b1: answered }, selectedId: null })
})

test('a question outside the chosen project is not left open', () => {
  const selected = selectRow(fresh, 'b1')
  expect(chooseProject(list, selected, 'Wind B').selectedId).toBe('b1')
  expect(chooseProject(list, selected, 'Solar A').selectedId).toBeNull()
})

test('a thread that could not be checked stays open in every project', () => {
  expect(chooseProject(list, selectRow(fresh, 'thread-x'), 'Solar A').selectedId).toBe('thread-x')
})

test('selecting the open question again closes it', () => {
  expect(selectRow(selectRow(fresh, 'b1'), 'b1').selectedId).toBeNull()
})

test('closing the thread or the notice keeps the marks', () => {
  const state = mark(selectRow(fresh, 'b1'), 'b1')
  expect(closeThread(state)).toEqual({ ...state, selectedId: null })
  expect(dismissNotice(state)).toEqual({ ...state, lastChange: null })
})

test('marks from another tab replace the marks here', () => {
  const state = adoptSavedMarks(list, selectRow(fresh, 'b1'), JSON.stringify({ b1: answered }))
  expect(state).toMatchObject({ marks: { b1: answered }, selectedId: null, lastChange: null })
})

describe('copying a draft', () => {
  const copied = { requestId: 'b1', address: 'anna@client-a.example', outcome: 'copied' as const }
  const selected = selectRow(fresh, 'b1')

  test('is remembered and does not clear the question', () => {
    const state = rememberCopy(selected, copied)
    expect(state).toEqual({ ...selected, copyResult: copied })
    expect(visibleItems(list, state).open).toHaveLength(4)
  })

  test('is ignored when another question was opened in the meantime', () => {
    expect(rememberCopy(selectRow(fresh, 'a1'), copied).copyResult).toBeNull()
  })

  test('is forgotten when the question is closed, cleared or opened again', () => {
    const state = rememberCopy(selected, copied)
    expect(selectRow(state, 'a1').copyResult).toBeNull()
    expect(closeThread(state).copyResult).toBeNull()
    expect(mark(state, 'b1').copyResult).toBeNull()
  })
})
