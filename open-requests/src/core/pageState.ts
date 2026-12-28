import type { ListItem, OpenList } from './list.ts'
import { changeMark, readMarks, type Mark, type Marks } from './marks.ts'

export type LastChange = { itemId: string; previousMark: Mark | null }

export type MessageId = 'answer' | 'question'

export type CopyResult = { requestId: string; messageId: MessageId; outcome: 'copied' | 'failed' }

export type PageState = {
  marks: Marks
  project: string | null
  projectOrder: string[]
  selectedId: string | null
  isNaming: boolean
  lastChange: LastChange | null
  copyResult: CopyResult | null
}

export type SavedChoices = { marks: string | null; project: string | null }

export const longestWait = (items: ListItem[]): number =>
  items.reduce((longest, { daysWaiting }) => Math.max(longest, daysWaiting), 0)

export const itemsInProject = (items: ListItem[], project: string | null): ListItem[] =>
  project === null ? items : items.filter((item) => item.project === project)

export const openItems = (items: ListItem[], marks: Marks): ListItem[] => items.filter(({ id }) => !marks[id])

const orderProjects = (items: ListItem[], marks: Marks): string[] => {
  const longestOpenWait = (project: string): number => longestWait(openItems(itemsInProject(items, project), marks))
  return [...new Set(items.map(({ project }) => project))].toSorted(
    (first, second) => longestOpenWait(second) - longestOpenWait(first),
  )
}

export const sortForPage = (items: ListItem[], projectOrder: string[]): ListItem[] =>
  items.toSorted(
    (first, second) =>
      projectOrder.indexOf(first.project) - projectOrder.indexOf(second.project) ||
      second.daysWaiting - first.daysWaiting,
  )

const waitingItems = (items: ListItem[], marks: Marks): ListItem[] =>
  items
    .filter(({ id }) => marks[id]?.kind === 'waiting')
    .toSorted((first, second) => second.daysWaiting - first.daysWaiting)

export const visibleItems = ({ items }: OpenList, { project, projectOrder, marks }: PageState) => {
  const shown = itemsInProject(items, project)
  return { open: sortForPage(openItems(shown, marks), projectOrder), waiting: waitingItems(shown, marks) }
}

const keepVisibleSelection = (list: OpenList, state: PageState): PageState => {
  const { open, waiting } = visibleItems(list, state)
  const isVisible =
    [...open, ...waiting].some(({ id }) => id === state.selectedId) ||
    list.notChecked.some(({ threadId }) => threadId === state.selectedId)
  return isVisible ? state : { ...state, selectedId: null }
}

const chooseNext = (items: ListItem[], itemId: string): string | null => {
  const position = items.findIndex(({ id }) => id === itemId)
  const next = items[position + 1] ?? items[0]
  return next && next.id !== itemId ? next.id : null
}

export const openPage = (list: OpenList, saved: SavedChoices): PageState => {
  const marks = readMarks(saved.marks)
  return {
    marks,
    project: list.items.some(({ project }) => project === saved.project) ? saved.project : null,
    projectOrder: orderProjects(list.items, marks),
    selectedId: null,
    isNaming: false,
    lastChange: null,
    copyResult: null,
  }
}

export const selectRow = (state: PageState, rowId: string): PageState => ({
  ...state,
  selectedId: rowId === state.selectedId ? null : rowId,
  isNaming: false,
  copyResult: null,
})

export const startNaming = (state: PageState): PageState => ({ ...state, isNaming: true })

export const stopNaming = (state: PageState): PageState => ({ ...state, isNaming: false })

export const closeThread = (state: PageState): PageState => ({
  ...state,
  selectedId: null,
  copyResult: null,
})

export const rememberCopy = (state: PageState, copyResult: CopyResult): PageState =>
  state.selectedId === copyResult.requestId ? { ...state, copyResult } : state

export const dismissNotice = (state: PageState): PageState => ({ ...state, lastChange: null })

export const chooseProject = (list: OpenList, state: PageState, project: string | null): PageState =>
  keepVisibleSelection(list, { ...state, project })

export const changeQuestion = (list: OpenList, state: PageState, itemId: string, mark: Mark | null): PageState => {
  const previousMark = state.marks[itemId] ?? null
  const { open, waiting } = visibleItems(list, state)
  const staysInPlace = mark === null || (mark.kind === 'waiting' && previousMark?.kind === 'waiting')
  return {
    ...state,
    marks: changeMark(state.marks, itemId, mark),
    selectedId: staysInPlace ? itemId : chooseNext(previousMark?.kind === 'waiting' ? waiting : open, itemId),
    isNaming: false,
    lastChange: { itemId, previousMark },
    copyResult: null,
  }
}

const chooseProjectShowing = ({ items }: OpenList, project: string | null, itemId: string): string | null => {
  const item = items.find(({ id }) => id === itemId)
  return project === null || !item ? project : item.project
}

export const undoLastChange = (list: OpenList, state: PageState): PageState => {
  if (!state.lastChange) return state
  const { itemId, previousMark } = state.lastChange
  return keepVisibleSelection(list, {
    ...state,
    marks: changeMark(state.marks, itemId, previousMark),
    project: chooseProjectShowing(list, state.project, itemId),
    selectedId: itemId,
    isNaming: false,
    lastChange: null,
  })
}

export const adoptSavedMarks = (list: OpenList, state: PageState, savedMarks: string | null): PageState =>
  keepVisibleSelection(list, { ...state, marks: readMarks(savedMarks), lastChange: null })
