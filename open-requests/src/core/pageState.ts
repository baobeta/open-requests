import type { ListItem, OpenList } from './list.ts'
import { changeMark, readMarks, writeMarks, type Mark, type Marks } from './marks.ts'
import { findDraft, type PageDrafts } from './pageDrafts.ts'

export type ViewName = 'open' | 'waiting' | 'cleared' | 'not-checked'

export const PREPARED_STEPS = ['reply', 'ask', 'nothing'] as const

export type PreparedStep = (typeof PREPARED_STEPS)[number]

export type StepFilter = 'all' | PreparedStep

export type Place = { view: ViewName; project: string | null; step: StepFilter }

export type LastChange = { itemId: string; previousMark: Mark | null }

export type MessageId = 'answer' | 'question'

export type CopyResult = { requestId: string; messageId: MessageId; outcome: 'copied' | 'failed' }

export type PageState = Place & {
  marks: Marks
  selectedId: string | null
  lastChange: LastChange | null
  copyResults: CopyResult[]
}

export type PageContext = { list: OpenList; drafts: PageDrafts; isWide: boolean }

export type SavedChoices = { marks: string | null; project: string | null }

export type QuestionAction = { kind: 'mark'; mark: Mark } | { kind: 'put-back' }

const viewOfMark = (mark: Mark | null | undefined): ViewName => {
  if (!mark) return 'open'
  return mark.kind === 'waiting' ? 'waiting' : 'cleared'
}

const isInProject = (item: ListItem, project: string | null): boolean => project === null || item.project === project

export const preparedStepOf = (drafts: PageDrafts, itemId: string): PreparedStep => {
  const nextStep = findDraft(drafts, itemId)?.nextStep
  return nextStep === undefined || nextStep === 'person' ? 'nothing' : nextStep
}

export const questionsAt = (
  { list, drafts }: PageContext,
  marks: Marks,
  { view, project, step }: Place,
): ListItem[] => {
  const hasChosenStep = ({ id }: ListItem): boolean =>
    view !== 'open' || step === 'all' || preparedStepOf(drafts, id) === step
  return list.items
    .filter((item) => viewOfMark(marks[item.id]) === view && isInProject(item, project) && hasChosenStep(item))
    .toSorted((first, second) => second.daysWaiting - first.daysWaiting)
}

export const visibleRowIds = (context: PageContext, state: PageState): string[] =>
  state.view === 'not-checked'
    ? context.list.notChecked.map(({ threadId }) => threadId)
    : questionsAt(context, state.marks, state).map(({ id }) => id)

export const selectRow = (state: PageState, rowId: string | null): PageState =>
  rowId === state.selectedId ? state : { ...state, selectedId: rowId, copyResults: [] }

export const fitToScreen = (context: PageContext, state: PageState): PageState => {
  const rowIds = visibleRowIds(context, state)
  if (state.selectedId !== null && rowIds.includes(state.selectedId)) return state
  return selectRow(state, context.isWide ? (rowIds[0] ?? null) : null)
}

export const openPage = (context: PageContext, saved: SavedChoices): PageState =>
  fitToScreen(context, {
    view: 'open',
    project: context.list.items.some(({ project }) => project === saved.project) ? saved.project : null,
    step: 'all',
    marks: readMarks(saved.marks),
    selectedId: null,
    lastChange: null,
    copyResults: [],
  })

export const goTo = (context: PageContext, state: PageState, place: Partial<Place>): PageState =>
  fitToScreen(context, { ...state, ...place })

export const chooseView = (context: PageContext, state: PageState, view: ViewName): PageState =>
  goTo(context, state, { view })

export const chooseStep = (context: PageContext, state: PageState, step: StepFilter): PageState =>
  goTo(context, state, { step })

export const chooseProject = (context: PageContext, state: PageState, project: string | null): PageState =>
  goTo(context, state, { project, view: state.view === 'not-checked' ? 'open' : state.view })

export const closeQuestion = ({ isWide }: PageContext, state: PageState): PageState =>
  isWide ? state : selectRow(state, null)

export const rememberCopy = (state: PageState, copyResult: CopyResult): PageState => {
  if (state.selectedId !== copyResult.requestId) return state
  const otherResults = state.copyResults.filter(({ messageId }) => messageId !== copyResult.messageId)
  return { ...state, copyResults: [...otherResults, copyResult] }
}

const chooseNext = (rowIds: string[], rowId: string): string | null => {
  const next = rowIds[rowIds.indexOf(rowId) + 1] ?? rowIds[0]
  return next === undefined || next === rowId ? null : next
}

export const changeQuestion = (
  context: PageContext,
  state: PageState,
  itemId: string,
  mark: Mark | null,
): PageState => {
  const changed: PageState = {
    ...state,
    marks: changeMark(state.marks, itemId, mark),
    lastChange: { itemId, previousMark: state.marks[itemId] ?? null },
  }
  const staysInList = visibleRowIds(context, changed).includes(itemId)
  return selectRow(changed, staysInList ? itemId : chooseNext(visibleRowIds(context, state), itemId))
}

const findSelectedQuestion = ({ list }: PageContext, { selectedId }: PageState): ListItem | undefined =>
  list.items.find(({ id }) => id === selectedId)

export const takeAction = (context: PageContext, state: PageState, action: QuestionAction): PageState => {
  const question = findSelectedQuestion(context, state)
  if (!question) return state
  switch (action.kind) {
    case 'mark':
      return changeQuestion(context, state, question.id, action.mark)
    case 'put-back':
      return changeQuestion(context, state, question.id, null)
  }
}

const marksBeforeLastChange = ({ marks, lastChange }: PageState): Marks =>
  lastChange ? changeMark(marks, lastChange.itemId, lastChange.previousMark) : marks

export const rowIdsBeforeLastChange = (context: PageContext, state: PageState): string[] =>
  visibleRowIds(context, { ...state, marks: marksBeforeLastChange(state) })

const findPlaceShowing = (context: PageContext, state: PageState, item: ListItem): Place => {
  const view = viewOfMark(state.marks[item.id])
  const project = isInProject(item, state.project) ? state.project : null
  const place: Place = { view, project, step: state.step }
  const isShown = questionsAt(context, state.marks, place).some(({ id }) => id === item.id)
  return isShown ? place : { ...place, step: 'all' }
}

export const undoLastChange = (context: PageContext, state: PageState): PageState => {
  const item = context.list.items.find(({ id }) => id === state.lastChange?.itemId)
  if (!item) return state
  const undone: PageState = { ...state, marks: marksBeforeLastChange(state), lastChange: null }
  return selectRow({ ...undone, ...findPlaceShowing(context, undone, item) }, item.id)
}

export const adoptSavedMarks = (context: PageContext, state: PageState, savedMarks: string | null): PageState => {
  const marks = readMarks(savedMarks)
  if (writeMarks(marks) === writeMarks(state.marks)) return state
  return fitToScreen(context, { ...state, marks, lastChange: null })
}
