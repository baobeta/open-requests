import type { NextStep } from './draft.ts'
import { entriesOf, isQuestion, type ListEntry, type ListItem, type OpenList } from './list.ts'
import type { Thread } from './mail.ts'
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

export type MessagePart = { messageId: MessageId; part: 'text' | 'address' }

export type CopyResult = MessagePart & { requestId: string; outcome: 'copied' | 'failed' }

export type PageState = Place &
  MarksOnPage & {
    selectedId: string | null
    isChangedByOthers: boolean
    isNaming: boolean
    isNameMissing: boolean
    changes: Change[]
    copyResults: CopyResult[]
    knownQuestionIds: string[]
    newQuestionIds: string[]
  }

export type PageContext = { list: OpenList & { threads: Thread[] }; drafts: PageDrafts; isWide: boolean }

export type SavedChoices = { marks: LoadedMarks; marksInBrowser: string | null; project: string | null }

export type QuestionAction = { kind: 'mark'; mark: Mark } | { kind: 'put-back' } | { kind: 'name-person' }

const viewOfEntry = (entry: ListEntry, mark: Mark | undefined): ViewName => {
  if (!isQuestion(entry)) return mark ? 'cleared' : 'not-checked'
  if (!mark) return 'open'
  return mark.kind === 'waiting' ? 'waiting' : 'cleared'
}

const isInProject = (entry: ListEntry, { view, project }: ListPart): boolean =>
  project === null || view === 'not-checked' || (isQuestion(entry) && entry.project === project)

const waitOf = (entry: ListEntry): number => (isQuestion(entry) ? entry.daysWaiting : 0)

const byLongestWait = (first: ListEntry, second: ListEntry): number => waitOf(second) - waitOf(first)

const byNewestChange = (page: MarksOnPage) => {
  const timeOf = ({ id }: ListEntry): number => Date.parse(findChangeTime(page, id) ?? '') || Infinity
  return (first: ListEntry, second: ListEntry): number => (timeOf(first) < timeOf(second) ? 1 : -1)
}

export const entriesAt = ({ list, drafts }: PageContext, page: MarksOnPage, part: ListPart): ListEntry[] => {
  const { view, step } = part
  const hasChosenStep = ({ id }: ListEntry): boolean =>
    view !== 'open' || step === 'all' || findDraft(drafts, id)?.nextStep === step
  return entriesOf(list)
    .filter(
      (entry) => viewOfEntry(entry, page.marks[entry.id]) === view && isInProject(entry, part) && hasChosenStep(entry),
    )
    .toSorted(view === 'cleared' ? byNewestChange(page) : byLongestWait)
}

export const questionsAt = (context: PageContext, page: MarksOnPage, part: ListPart): ListItem[] =>
  entriesAt(context, page, part).filter(isQuestion)

const searchedTexts = ({ list }: PageContext, entry: ListEntry): string[] => {
  const firstEmail = list.threads.find(({ id }) => id === entry.threadId)?.emails[0]
  return isQuestion(entry)
    ? [entry.askedBy, entry.quote, firstEmail?.subject ?? '']
    : [firstEmail?.from.name ?? '', entry.subject]
}

export const findEntries = (context: PageContext, page: MarksOnPage, place: Place): ListEntry[] =>
  entriesAt(context, page, place).filter((entry) => matchesSearch(place.search, searchedTexts(context, entry)))

export const visibleRowIds = (context: PageContext, state: PageState): string[] =>
  findEntries(context, state, state).map(({ id }) => id)

export const selectRow = (state: PageState, rowId: string | null): PageState =>
  rowId === state.selectedId
    ? state
    : {
        ...state,
        selectedId: rowId,
        isChangedByOthers: false,
        isNaming: false,
        copyResults: [],
        newQuestionIds: state.newQuestionIds.filter((id) => id !== rowId),
      }

export const fitToScreen = (context: PageContext, state: PageState): PageState => {
  const rowIds = visibleRowIds(context, state)
  if (state.selectedId !== null && (state.isChangedByOthers || rowIds.includes(state.selectedId))) return state
  return selectRow(state, context.isWide ? (rowIds[0] ?? null) : null)
}

const listQuestionIds = ({ list }: PageContext): string[] => list.items.map(({ id }) => id)

const listIds = ({ list }: PageContext): string[] => entriesOf(list).map(({ id }) => id)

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
    knownQuestionIds: listQuestionIds(context),
    newQuestionIds: [],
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
  const otherResults = state.copyResults.filter(
    ({ messageId, part }) => messageId !== copyResult.messageId || part !== copyResult.part,
  )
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

const findEntry = ({ list }: PageContext, entryId: string | null | undefined): ListEntry | undefined =>
  entriesOf(list).find(({ id }) => id === entryId)

export const takeAction = (context: PageContext, state: PageState, action: QuestionAction): PageState => {
  const entry = findEntry(context, state.selectedId)
  if (!entry) return state
  switch (action.kind) {
    case 'mark':
      return changeQuestion(context, state, entry.id, action.mark)
    case 'put-back':
      return changeQuestion(context, state, entry.id, null)
    case 'name-person':
      return startNaming(state)
  }
}

export const savePerson = (context: PageContext, state: PageState, writtenName: string): PageState => {
  const question = findEntry(context, state.selectedId)
  const name = readPersonName(writtenName)
  if (!question) return state
  if (name === null) return { ...state, isNameMissing: true }
  const mark = state.marks[question.id]
  if (mark?.kind === 'waiting' && mark.on === name) return stopNaming(state)
  return changeQuestion(context, state, question.id, { kind: 'waiting', on: name })
}

const findPlaceShowing = (context: PageContext, state: PageState, entry: ListEntry): Place => {
  const view = viewOfEntry(entry, state.marks[entry.id])
  const project = isInProject(entry, { ...state, view }) ? state.project : null
  const isShownAt = (place: Place): boolean => findEntries(context, state, place).some(({ id }) => id === entry.id)
  const place: Place = { view, project, step: 'all', search: '' }
  const withSearch: Place = { ...place, search: state.search }
  const besideSearch = isShownAt(withSearch) ? withSearch : place
  const withStep: Place = { ...besideSearch, step: state.step }
  return isShownAt(withStep) ? withStep : besideSearch
}

export const showQuestion = (context: PageContext, state: PageState, itemId: string): PageState => {
  const entry = findEntry(context, itemId)
  return entry ? selectRow({ ...state, ...findPlaceShowing(context, state, entry) }, entry.id) : state
}

const EVERYTHING_OPEN: ListPart = { view: 'open', project: null, step: 'all' }

export const findNewQuestions = (context: PageContext, state: PageState): ListItem[] =>
  questionsAt(context, state, EVERYTHING_OPEN).filter(({ id }) => state.newQuestionIds.includes(id))

export const showNewQuestion = (context: PageContext, state: PageState): PageState => {
  const [question] = findNewQuestions(context, state)
  return question ? showQuestion(context, state, question.id) : state
}

export const dismissNewQuestions = (state: PageState): PageState => ({ ...state, newQuestionIds: [] })

export const undoLastChange = (context: PageContext, state: PageState): PageState => {
  const lastChange = state.changes.at(-1)
  const entry = findEntry(context, lastChange?.itemId)
  if (!lastChange || !entry) return state
  const undone: PageState = {
    ...state,
    ...changeMarkOnPage(state, entry.id, lastChange.previousMark),
    isChangedByOthers: false,
    isNaming: false,
    changes: state.changes.slice(0, -1),
  }
  return selectRow({ ...undone, ...findPlaceShowing(context, undone, entry) }, entry.id)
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
  const isStillListed = findEntry(context, state.selectedId) !== undefined
  const listedIds = listIds(context)
  const questionIds = listQuestionIds(context)
  const arrivedIds = questionIds.filter((id) => !state.knownQuestionIds.includes(id))
  const kept: PageState = {
    ...state,
    isChangedByOthers: isStillListed && state.isChangedByOthers,
    changes: state.changes.filter(({ itemId }) => listedIds.includes(itemId)),
    knownQuestionIds: [...state.knownQuestionIds, ...arrivedIds],
    newQuestionIds: [...state.newQuestionIds, ...arrivedIds],
  }
  const adopted = fitToScreen(context, adoptMarks(context, kept, adoptLoadedMarks(kept, loaded)))
  const openIds = findNewQuestions(context, adopted).map(({ id }) => id)
  return { ...adopted, newQuestionIds: adopted.newQuestionIds.filter((id) => openIds.includes(id)) }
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
