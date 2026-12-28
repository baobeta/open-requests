import { useTitle } from '@vueuse/core'
import { computed, shallowRef, watch } from 'vue'
import type { DraftMessageView } from '@open-requests/core/draftView'
import { writeMarks } from '@open-requests/core/marks'
import type { PageDrafts } from '@open-requests/core/pageDrafts'
import type { PageList } from '@open-requests/core/pageList'
import {
  adoptSavedMarks,
  chooseProject,
  chooseStep,
  chooseView,
  closeQuestion,
  dismissNotice,
  fitToScreen,
  goTo,
  openPage,
  rememberCopy,
  savePerson,
  selectRow,
  stopNaming,
  takeAction,
  undoLastChange,
  type PageState,
  type Place,
  type QuestionAction,
  type StepFilter,
  type ViewName,
} from '@open-requests/core/pageState'
import { viewPage, type PageMaterial } from '@open-requests/core/pageView'
import { useCopy } from './useCopy.ts'
import { useSavedChoices } from './useSavedChoices.ts'
import { useScreenSize } from './useScreenSize.ts'
import { useSteadyFocus } from './useSteadyFocus.ts'

export const useQuestionList = (list: PageList, drafts: PageDrafts) => {
  const { isWide, hasRail } = useScreenSize()
  const { marks: savedMarks, project: savedProject, isSaved } = useSavedChoices()
  const copyText = useCopy()

  const material = computed((): PageMaterial => ({ list, drafts, isWide: isWide.value }))
  const state = shallowRef(openPage(material.value, { marks: savedMarks.value, project: savedProject.value }))
  const view = computed(() => viewPage(material.value, state.value, isSaved.value))

  const change = (decide: (material: PageMaterial, state: PageState) => PageState) => {
    state.value = decide(material.value, state.value)
  }

  watch(isWide, () => change(fitToScreen))
  watch(savedMarks, (marks) => change((now, current) => adoptSavedMarks(now, current, marks)))
  watch(
    () => state.value.marks,
    (marks) => {
      savedMarks.value = writeMarks(marks)
    },
  )
  watch(
    () => state.value.project,
    (project) => {
      savedProject.value = project
    },
  )
  useTitle(() => view.value.tabTitle)
  const { returnToList } = useSteadyFocus(state, isWide)

  const copy = async (requestId: string, { messageId, text }: DraftMessageView) => {
    const outcome = await copyText(text)
    change((_, current) => rememberCopy(current, { requestId, messageId, outcome }))
  }

  return {
    view,
    isWide,
    hasRail,
    copy,
    returnToList,
    chooseView: (name: ViewName) => change((now, current) => chooseView(now, current, name)),
    chooseProject: (project: string | null) => change((now, current) => chooseProject(now, current, project)),
    chooseStep: (step: StepFilter) => change((now, current) => chooseStep(now, current, step)),
    goTo: (place: Partial<Place>) => change((now, current) => goTo(now, current, place)),
    select: (rowId: string) => change((_, current) => selectRow(current, rowId)),
    close: () => change(closeQuestion),
    act: (action: QuestionAction) => change((now, current) => takeAction(now, current, action)),
    stopNaming: () => change((_, current) => stopNaming(current)),
    savePerson: (name: string) => change((now, current) => savePerson(now, current, name)),
    undo: () => change(undoLastChange),
    dismissNotice: () => change((_, current) => dismissNotice(current)),
  }
}
