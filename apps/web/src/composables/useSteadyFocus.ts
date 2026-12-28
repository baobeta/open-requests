import { watch, type Ref } from 'vue'
import type { PageState, Place } from '@open-requests/core/pageState'

export const LIST_TITLE_ID = 'list-title'
export const QUESTION_TITLE_ID = 'question-title'
export const SEARCH_FIELD_ID = 'search-field'
export const SIGN_IN_TITLE_ID = 'sign-in-title'

const findRow = (rowId: string | null) =>
  document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(rowId ?? '')}"]`)

const focusWithoutScrolling = (element: HTMLElement | null) => element?.focus({ preventScroll: true })

const focusById = (id: string) => focusWithoutScrolling(document.getElementById(id))

export const focusListTitle = () => focusById(LIST_TITLE_ID)

export const focusQuestionTitle = () => focusById(QUESTION_TITLE_ID)

export const focusSearchField = () => focusById(SEARCH_FIELD_ID)

export const focusSignInTitle = () => focusById(SIGN_IN_TITLE_ID)

const isFormCancelled = (now: PageState, before: PageState) =>
  before.isNaming && !now.isNaming && now.marks === before.marks && now.selectedId === before.selectedId

const PLACE: (keyof Place)[] = ['view', 'project', 'step', 'search']

const isAtSamePlace = (now: PageState, before: PageState) =>
  now.selectedId === before.selectedId && PLACE.every((part) => now[part] === before[part])

const hasLostFocus = () => document.activeElement === null || document.activeElement === document.body

export const useSteadyFocus = (state: Readonly<Ref<PageState>>, isWide: Readonly<Ref<boolean>>) => {
  let lastOpenRowId = state.value.selectedId
  let hadFocus = false

  watch(
    state,
    () => {
      hadFocus = !hasLostFocus()
    },
    { flush: 'sync' },
  )

  watch(
    state,
    (now, before) => {
      if (isFormCancelled(now, before) || (isAtSamePlace(now, before) && !hadFocus)) return
      const { selectedId } = now
      if (selectedId === null) {
        if (isWide.value && hasLostFocus()) focusListTitle()
        return
      }
      lastOpenRowId = selectedId
      if (!isAtSamePlace(now, before)) findRow(selectedId)?.scrollIntoView({ block: 'nearest' })
      if (hasLostFocus()) focusQuestionTitle()
    },
    { flush: 'post' },
  )

  const returnToList = () => {
    const row = findRow(lastOpenRowId)
    if (row) focusWithoutScrolling(row)
    else focusListTitle()
  }

  return { returnToList }
}
