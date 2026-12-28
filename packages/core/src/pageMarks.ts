import { NEVER_MARKED, type SavedMark, type SavedMarks } from './markChange.ts'
import type { LoadedMarks, MarkAnswer, MarkWish } from './markMessages.ts'
import { changeMark, isSameMark, type Mark, type Marks } from './marks.ts'

export type MarkConflict = { itemId: string; mine: Mark | null }

export type FailedSave = { itemIds: string[]; reason: string }

export type MarkToSend = Omit<MarkWish, 'questionId'> & { itemId: string }

export type MarksOnPage = {
  marks: Marks
  savedMarks: SavedMarks
  unansweredSaves: MarkToSend[]
  conflicts: MarkConflict[]
  failedSave: FailedSave | null
  marksProblem: string | null
}

const NO_MARKS: MarksOnPage = {
  marks: {},
  savedMarks: {},
  unansweredSaves: [],
  conflicts: [],
  failedSave: null,
  marksProblem: null,
}

const shownMark = ({ marks }: MarksOnPage, itemId: string): Mark | null => marks[itemId] ?? null

const lastSeen = ({ savedMarks }: MarksOnPage, itemId: string): SavedMark => savedMarks[itemId] ?? NEVER_MARKED

const isChanged = (page: MarksOnPage, itemId: string): boolean =>
  !isSameMark(shownMark(page, itemId), lastSeen(page, itemId).mark)

export const findChangeTime = (page: MarksOnPage, itemId: string): string | null =>
  isChanged(page, itemId) ? null : lastSeen(page, itemId).changedAt

const isUnsent = (page: MarksOnPage, itemId: string): boolean =>
  isChanged(page, itemId) || page.unansweredSaves.some((save) => save.itemId === itemId)

export const hasUnsavedChange = (page: MarksOnPage, itemIds: string[]): boolean =>
  itemIds.some((itemId) => isUnsent(page, itemId))

const withoutSaves = (saves: MarkToSend[], itemId: string): MarkToSend[] =>
  saves.filter((save) => save.itemId !== itemId)

const addSave = (saves: MarkToSend[], added: MarkToSend): MarkToSend[] => [
  ...saves.filter((save) => save.itemId !== added.itemId || !isSameMark(save.mark, added.mark)),
  added,
]

const withoutConflict = (conflicts: MarkConflict[], itemId: string): MarkConflict[] =>
  conflicts.filter((conflict) => conflict.itemId !== itemId)

export const adoptLoadedMarks = (page: MarksOnPage, loaded: LoadedMarks): MarksOnPage => {
  if (loaded.outcome === 'failed') return { ...page, marksProblem: loaded.reason }
  const news = Object.entries(loaded.marks).filter(
    ([itemId, { version }]) => version !== lastSeen(page, itemId).version && !isUnsent(page, itemId),
  )
  if (news.length === 0 && page.failedSave === null && page.marksProblem === null) return page
  const marks = news.reduce((current, [itemId, { mark }]) => changeMark(current, itemId, mark), page.marks)
  return {
    ...page,
    marks,
    savedMarks: { ...page.savedMarks, ...Object.fromEntries(news) },
    conflicts: page.conflicts.filter(({ itemId, mine }) => !isSameMark(mine, marks[itemId] ?? null)),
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

export const sendFailedSavesAgain = (page: MarksOnPage): MarksOnPage => ({ ...page, failedSave: null })

export const chooseMarkToSend = (page: MarksOnPage): MarkToSend | null => {
  const itemIds = [
    ...Object.keys(page.marks),
    ...Object.keys(page.savedMarks),
    ...page.unansweredSaves.map((save) => save.itemId),
  ]
  const itemId = itemIds.find((id) => isUnsent(page, id) && !page.failedSave?.itemIds.includes(id))
  return itemId === undefined
    ? null
    : { itemId, mark: shownMark(page, itemId), seenVersion: lastSeen(page, itemId).version }
}

const showTheirs = (page: MarksOnPage, itemId: string, theirs: SavedMark): MarksOnPage => {
  const mine = shownMark(page, itemId)
  const mustChoose = isChanged(page, itemId) && !isSameMark(mine, theirs.mark)
  const otherConflicts = withoutConflict(page.conflicts, itemId)
  return {
    ...page,
    marks: changeMark(page.marks, itemId, theirs.mark),
    savedMarks: { ...page.savedMarks, [itemId]: theirs },
    conflicts: mustChoose ? [...otherConflicts, { itemId, mine }] : otherConflicts,
  }
}

const noteFailedSave = (page: MarksOnPage, itemId: string, reason: string): MarksOnPage => ({
  ...page,
  failedSave: { itemIds: [...(page.failedSave?.itemIds ?? []), itemId], reason },
})

const isOwnSave = ({ unansweredSaves }: MarksOnPage, itemId: string, { mark, version }: SavedMark): boolean =>
  unansweredSaves.some(
    (save) => save.itemId === itemId && save.seenVersion + 1 === version && isSameMark(save.mark, mark),
  )

export const adoptAnswer = (page: MarksOnPage, sent: MarkToSend, answer: MarkAnswer): MarksOnPage => {
  const { itemId } = sent
  const answered = { ...page, unansweredSaves: withoutSaves(page.unansweredSaves, itemId) }
  switch (answer.outcome) {
    case 'saved':
      return { ...answered, savedMarks: { ...page.savedMarks, [itemId]: answer.saved } }
    case 'conflict':
      return isOwnSave(page, itemId, answer.saved)
        ? { ...answered, savedMarks: { ...page.savedMarks, [itemId]: answer.saved } }
        : showTheirs(answered, itemId, answer.saved)
    case 'refused':
      return noteFailedSave(page, itemId, answer.reason)
    case 'failed':
      return noteFailedSave({ ...page, unansweredSaves: addSave(page.unansweredSaves, sent) }, itemId, answer.reason)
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
    isChanged(page, itemId) ||
    page.conflicts.some((conflict) => conflict.itemId === itemId)
  return Object.fromEntries(Object.entries(browserMarks).filter(([itemId]) => mustStay(itemId)))
}
