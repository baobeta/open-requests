import type { Failure } from './commandResult.ts'
import { NEVER_MARKED, type MarkOutcome, type SavedMark, type SavedMarks } from './markChange.ts'
import type { LoadedMarks, MarkWish } from './markMessages.ts'
import { changeMark, isSameMark, type Mark, type Marks } from './marks.ts'

export type MarkConflict = { itemId: string; mine: Mark | null }

export type FailedSave = { itemIds: string[]; reason: string }

export type MarksOnPage = {
  marks: Marks
  savedMarks: SavedMarks
  conflicts: MarkConflict[]
  failedSave: FailedSave | null
  marksProblem: string | null
}

export type MarkToSend = Omit<MarkWish, 'questionId'> & { itemId: string }

const NO_MARKS: MarksOnPage = { marks: {}, savedMarks: {}, conflicts: [], failedSave: null, marksProblem: null }

const shownMark = ({ marks }: MarksOnPage, itemId: string): Mark | null => marks[itemId] ?? null

const lastSeen = ({ savedMarks }: MarksOnPage, itemId: string): SavedMark => savedMarks[itemId] ?? NEVER_MARKED

const isUnsent = (page: MarksOnPage, itemId: string): boolean =>
  !isSameMark(shownMark(page, itemId), lastSeen(page, itemId).mark)

const withoutConflict = (conflicts: MarkConflict[], itemId: string): MarkConflict[] =>
  conflicts.filter((conflict) => conflict.itemId !== itemId)

export const adoptLoadedMarks = (page: MarksOnPage, loaded: LoadedMarks): MarksOnPage => {
  if (loaded.outcome === 'failed') return { ...page, marksProblem: loaded.reason }
  const news = Object.entries(loaded.marks).filter(
    ([itemId, { version }]) => version !== lastSeen(page, itemId).version && !isUnsent(page, itemId),
  )
  if (news.length === 0 && page.failedSave === null && page.marksProblem === null) return page
  return {
    ...page,
    marks: news.reduce((marks, [itemId, { mark }]) => changeMark(marks, itemId, mark), page.marks),
    savedMarks: { ...page.savedMarks, ...Object.fromEntries(news) },
    failedSave: null,
    marksProblem: null,
  }
}

export const showSavedMarks = (loaded: LoadedMarks): MarksOnPage => adoptLoadedMarks(NO_MARKS, loaded)

export const changeMarkOnPage = (page: MarksOnPage, itemId: string, mark: Mark | null): MarksOnPage => ({
  ...page,
  marks: changeMark(page.marks, itemId, mark),
  conflicts: withoutConflict(page.conflicts, itemId),
  failedSave: null,
})

export const chooseMarkToSend = (page: MarksOnPage): MarkToSend | null => {
  const itemIds = [...new Set([...Object.keys(page.marks), ...Object.keys(page.savedMarks)])]
  const itemId = itemIds.find((id) => isUnsent(page, id) && !page.failedSave?.itemIds.includes(id))
  return itemId === undefined
    ? null
    : { itemId, mark: shownMark(page, itemId), seenVersion: lastSeen(page, itemId).version }
}

const showTheirs = (page: MarksOnPage, itemId: string, theirs: SavedMark): MarksOnPage => {
  const mine = shownMark(page, itemId)
  const mustChoose = isUnsent(page, itemId) && !isSameMark(mine, theirs.mark)
  const otherConflicts = withoutConflict(page.conflicts, itemId)
  return {
    ...page,
    marks: changeMark(page.marks, itemId, theirs.mark),
    savedMarks: { ...page.savedMarks, [itemId]: theirs },
    conflicts: mustChoose ? [...otherConflicts, { itemId, mine }] : otherConflicts,
  }
}

export const adoptAnswer = (page: MarksOnPage, { itemId }: MarkToSend, answer: MarkOutcome | Failure): MarksOnPage => {
  switch (answer.outcome) {
    case 'saved':
      return { ...page, savedMarks: { ...page.savedMarks, [itemId]: answer.saved } }
    case 'conflict':
      return showTheirs(page, itemId, answer.saved)
    case 'failed':
      return {
        ...page,
        failedSave: { itemIds: [...(page.failedSave?.itemIds ?? []), itemId], reason: answer.reason },
      }
  }
}

export const keepTheirs = (page: MarksOnPage): MarksOnPage => ({ ...page, conflicts: page.conflicts.slice(1) })

export const replaceTheirs = (page: MarksOnPage): MarksOnPage => {
  const [conflict] = page.conflicts
  return conflict ? changeMarkOnPage(page, conflict.itemId, conflict.mine) : page
}

export const addBrowserMarks = (page: MarksOnPage, browserMarks: Marks, listedIds: string[]): MarksOnPage =>
  listedIds.reduce((current, itemId) => {
    const mark = browserMarks[itemId]
    if (!mark) return current
    const changed = { ...current, marks: changeMark(current.marks, itemId, mark) }
    const seen = lastSeen(current, itemId)
    return seen.version === NEVER_MARKED.version ? changed : showTheirs(changed, itemId, seen)
  }, page)

export const dropSentBrowserMarks = (browserMarks: Marks, page: MarksOnPage, listedIds: string[]): Marks => {
  const mustStay = (itemId: string): boolean =>
    !listedIds.includes(itemId) ||
    isUnsent(page, itemId) ||
    page.conflicts.some((conflict) => conflict.itemId === itemId)
  return Object.fromEntries(Object.entries(browserMarks).filter(([itemId]) => mustStay(itemId)))
}
