import type { NextStep } from './draft.ts'
import type { ListItem, OpenList, UncheckedThread } from './list.ts'
import type { Email, Thread } from './mail.ts'
import type { LoadedMarks } from './markMessages.ts'
import { isSameMark, readMarks, readPersonName, writeMarks, type Mark } from './marks.ts'
import { findDraft, type PageDrafts } from './pageDrafts.ts'
import {
  addBrowserMarks,
  adoptLoadedMarks,
  changeMarkOnPage,
  dropSentBrowserMarks,
  findChangeTime,
  replaceTheirs,
  showSavedMarks,
  type MarksOnPage,
} from './pageMarks.ts'
import { matchesSearch } from './questionSearch.ts'

export type ViewName = 'open' | 'waiting' | 'cleared' | 'not-checked'

export type StepFilter = 'all' | NextStep

export type ListPart = { view: ViewName; project: string | null; step: StepFilter }

export type Place = ListPart & { search: string }

export type Change = { itemId: string; previousMark: Mark | null }

export type MessageId = 'answer' | 'question'

export type CopyResult = { requestId: string; messageId: MessageId; outcome: 'copied' | 'failed' }

export type PageState = Place &
  MarksOnPage & {
    selectedId: string | null
    isChangedByOthers: boolean
    isNaming: boolean
    isNameMissing: boolean
    changes: Change[]
    copyResults: CopyResult[]
  }

export type PageContext = { list: OpenList & { threads: Thread[] }; drafts: PageDrafts; isWide: boolean }

export type SavedChoices = { marks: LoadedMarks; marksInBrowser: string | null; project: string | null }

export type QuestionAction = { kind: 'mark'; mark: Mark } | { kind: 'put-back' } | { kind: 'name-person' }

const viewOfMark = (mark: Mark | null | undefined): ViewName => {
  if (!mark) return 'open'
  return mark.kind === 'waiting' ? 'waiting' : 'cleared'
}

const isInProject = (item: ListItem, project: string | null): boolean => project === null || item.project === project

const byLongestWait = (first: ListItem, second: ListItem): number => second.daysWaiting - first.daysWaiting

const byNewestChange = (page: MarksOnPage) => {
  const timeOf = ({ id }: ListItem): number => Date.parse(findChangeTime(page, id) ?? '') || Infinity
  return (first: ListItem, second: ListItem): number => (timeOf(first) < timeOf(second) ? 1 : -1)
}

export const questionsAt = (
  { list, drafts }: PageContext,
  page: MarksOnPage,
  { view, project, step }: ListPart,
): ListItem[] => {
  const hasChosenStep = ({ id }: ListItem): boolean =>
    view !== 'open' || step === 'all' || findDraft(drafts, id)?.nextStep === step
  return list.items
    .filter((item) => viewOfMark(page.marks[item.id]) === view && isInProject(item, project) && hasChosenStep(item))
    .toSorted(view === 'cleared' ? byNewestChange(page) : byLongestWait)
}

const firstEmailOf = ({ list }: PageContext, searchedId: string): Email | undefined =>
  list.threads.find(({ id }) => id === searchedId)?.emails[0]

export const findQuestions = (context: PageContext, page: MarksOnPage, place: Place): ListItem[] =>
  questionsAt(context, page, place).filter(({ askedBy, quote, threadId }) =>
    matchesSearch(place.search, [askedBy, quote, firstEmailOf(context, threadId)?.subject ?? '']),
  )

export const findUnchecked = (context: PageContext, search: string): UncheckedThread[] =>
  context.list.notChecked.filter(({ threadId, subject }) =>
    matchesSearch(search, [firstEmailOf(context, threadId)?.from.name ?? '', subject]),
  )

export const visibleRowIds = (context: PageContext, state: PageState): string[] =>
  state.view === 'not-checked'
    ? findUnchecked(context, state.search).map(({ threadId }) => threadId)
    : findQuestions(context, state, state).map(({ id }) => id)

export const selectRow = (state: PageState, rowId: string | null): PageState =>
  rowId === state.selectedId
    ? state
    : { ...state, selectedId: rowId, isChangedByOthers: false, isNaming: false, copyResults: [] }

export const fitToScreen = (context: PageContext, state: PageState): PageState => {
  const rowIds = visibleRowIds(context, state)
  if (state.selectedId !== null && (state.isChangedByOthers || rowIds.includes(state.selectedId))) return state
  return selectRow(state, context.isWide ? (rowIds[0] ?? null) : null)
}

const listIds = ({ list }: PageContext): string[] => list.items.map(({ id }) => id)

export const openPage = (context: PageContext, saved: SavedChoices): PageState =>
  fitToScreen(context, {
    view: 'open',
    project: context.list.items.some(({ project }) => project === saved.project) ? saved.project : null,
    step: 'all',
    search: '',
    ...addBrowserMarks(showSavedMarks(saved.marks), readMarks(saved.marksInBrowser), listIds(context)),
    selectedId: null,
    isChangedByOthers: false,
    isNaming: false,
    isNameMissing: false,
    changes: [],
    copyResults: [],
  })

export const goTo = (context: PageContext, state: PageState, place: Partial<Place>): PageState =>
  fitToScreen(context, { ...state, ...place, isChangedByOthers: false })

export const chooseView = (context: PageContext, state: PageState, view: ViewName): PageState =>
  goTo(context, state, { view })

export const chooseStep = (context: PageContext, state: PageState, step: StepFilter): PageState =>
  goTo(context, state, { step })

export const chooseProject = (context: PageContext, state: PageState, project: string | null): PageState =>
  goTo(context, state, { project, view: state.view === 'not-checked' ? 'open' : state.view })

export const searchFor = (context: PageContext, state: PageState, search: string): PageState =>
  goTo(context, state, { search })

export const closeQuestion = ({ isWide }: PageContext, state: PageState): PageState =>
  isWide ? state : selectRow(state, null)

export const startNaming = (state: PageState): PageState => ({ ...state, isNaming: true, isNameMissing: false })

export const stopNaming = (state: PageState): PageState => ({ ...state, isNaming: false })

export const dismissNotice = (state: PageState): PageState => ({ ...state, changes: [] })

export const rememberCopy = (state: PageState, copyResult: CopyResult): PageState => {
  if (state.selectedId !== copyResult.requestId) return state
  const otherResults = state.copyResults.filter(({ messageId }) => messageId !== copyResult.messageId)
  return { ...state, copyResults: [...otherResults, copyResult] }
}

const chooseNext = (rowIds: string[], rowId: string): string | null => {
  const next = rowIds[rowIds.indexOf(rowId) + 1] ?? rowIds[0]
  return next === undefined || next === rowId ? null : next
}

const addChange = ({ changes, marks }: PageState, itemId: string): Change[] => [
  ...changes,
  { itemId, previousMark: marks[itemId] ?? null },
]

export const changeQuestion = (
  context: PageContext,
  state: PageState,
  itemId: string,
  mark: Mark | null,
): PageState => {
  const changed: PageState = {
    ...state,
    ...changeMarkOnPage(state, itemId, mark),
    isChangedByOthers: false,
    isNaming: false,
    changes: addChange(state, itemId),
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
    case 'name-person':
      return startNaming(state)
  }
}

export const savePerson = (context: PageContext, state: PageState, writtenName: string): PageState => {
  const question = findSelectedQuestion(context, state)
  const name = readPersonName(writtenName)
  if (!question) return state
  if (name === null) return { ...state, isNameMissing: true }
  const mark = state.marks[question.id]
  if (mark?.kind === 'waiting' && mark.on === name) return stopNaming(state)
  return changeQuestion(context, state, question.id, { kind: 'waiting', on: name })
}

const findPlaceShowing = (context: PageContext, state: PageState, item: ListItem): Place => {
  const view = viewOfMark(state.marks[item.id])
  const project = isInProject(item, state.project) ? state.project : null
  const isShownAt = (place: Place): boolean => findQuestions(context, state, place).some(({ id }) => id === item.id)
  const place: Place = { view, project, step: 'all', search: '' }
  const withSearch: Place = { ...place, search: state.search }
  const besideSearch = isShownAt(withSearch) ? withSearch : place
  const withStep: Place = { ...besideSearch, step: state.step }
  return isShownAt(withStep) ? withStep : besideSearch
}

export const showQuestion = (context: PageContext, state: PageState, itemId: string): PageState => {
  const item = context.list.items.find(({ id }) => id === itemId)
  return item ? selectRow({ ...state, ...findPlaceShowing(context, state, item) }, item.id) : state
}

export const undoLastChange = (context: PageContext, state: PageState): PageState => {
  const lastChange = state.changes.at(-1)
  const item = context.list.items.find(({ id }) => id === lastChange?.itemId)
  if (!lastChange || !item) return state
  const undone: PageState = {
    ...state,
    ...changeMarkOnPage(state, item.id, lastChange.previousMark),
    isChangedByOthers: false,
    isNaming: false,
    changes: state.changes.slice(0, -1),
  }
  return selectRow({ ...undone, ...findPlaceShowing(context, undone, item) }, item.id)
}

export const adoptMarks = (context: PageContext, state: PageState, adopted: MarksOnPage): PageState => {
  if (adopted.marks === state.marks) return adopted === state ? state : { ...state, ...adopted }
  const { changes, selectedId } = state
  const isChanged = (itemId: string): boolean => !isSameMark(state.marks[itemId] ?? null, adopted.marks[itemId] ?? null)
  const mustChoose = adopted.conflicts.some(({ itemId }) => itemId === selectedId)
  const isOpenQuestionChanged = selectedId !== null && isChanged(selectedId) && !mustChoose
  return fitToScreen(context, {
    ...state,
    ...adopted,
    isChangedByOthers: state.isChangedByOthers || isOpenQuestionChanged,
    changes: changes.filter(({ itemId }) => !isChanged(itemId)),
  })
}

export const adoptList = (context: PageContext, state: PageState, loaded: LoadedMarks): PageState => {
  const isStillListed =
    findSelectedQuestion(context, state) !== undefined ||
    context.list.notChecked.some(({ threadId }) => threadId === state.selectedId)
  const listedIds = listIds(context)
  const kept: PageState = {
    ...state,
    isChangedByOthers: isStillListed && state.isChangedByOthers,
    changes: state.changes.filter(({ itemId }) => listedIds.includes(itemId)),
  }
  return fitToScreen(context, adoptMarks(context, kept, adoptLoadedMarks(kept, loaded)))
}

export const chooseMine = (context: PageContext, state: PageState): PageState => {
  const [conflict] = state.conflicts
  if (!conflict) return state
  return fitToScreen(context, { ...state, ...replaceTheirs(state), changes: addChange(state, conflict.itemId) })
}

export const chooseMarksForBrowser = (
  context: PageContext,
  state: PageState,
  marksInBrowser: string | null,
): string | null => {
  const marks = dropSentBrowserMarks(readMarks(marksInBrowser), state, listIds(context))
  return Object.keys(marks).length > 0 ? writeMarks(marks) : null
}
