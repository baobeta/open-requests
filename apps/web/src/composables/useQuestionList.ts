import { useIntervalFn, useNow, useThrottleFn, useTitle } from '@vueuse/core'
import { computed, shallowRef, watch, type Ref } from 'vue'
import { keepTheirs } from '@open-requests/core/pageMarks'
import {
  adoptList,
  adoptMarks,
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
  stopNaming,
  takeAction,
  undoLastChange,
  type MessagePart,
  type PageState,
  type Place,
  type QuestionAction,
  type StepFilter,
  type ViewName,
} from '@open-requests/core/pageState'
import { viewPage, type PageMaterial } from '@open-requests/core/pageView'
import { chooseTimeZone } from '@open-requests/core/wording'
import { useBackButton } from './useBackButton.ts'
import { useCopy } from './useCopy.ts'
import type { PageData } from './usePageData.ts'
import { useMarksOnServer } from './useMarksOnServer.ts'
import type { ShownPerson } from './useServer.ts'
import { useSavedChoices } from './useSavedChoices.ts'
import { useScreenSize } from './useScreenSize.ts'
import { useSteadyFocus } from './useSteadyFocus.ts'

const PAUSE_BETWEEN_CLOCK_TIMES_IN_MILLISECONDS = 60_000
const SHORTEST_TIME_BETWEEN_ACTIONS_IN_MILLISECONDS = 500

const readTimeZone = (): string => chooseTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone)

const ignoreDoubleClick = <Arguments extends unknown[]>(act: (...parts: Arguments) => void) =>
  useThrottleFn(act, SHORTEST_TIME_BETWEEN_ACTIONS_IN_MILLISECONDS, false)

export const useQuestionList = (personId: ShownPerson, data: Readonly<Ref<PageData>>) => {
  const { isWide } = useScreenSize()
  const now = useNow({ scheduler: (update) => useIntervalFn(update, PAUSE_BETWEEN_CLOCK_TIMES_IN_MILLISECONDS) })
  const { marksInBrowser, project: savedProject, isProjectSaved } = useSavedChoices()
  const copyText = useCopy()

  const material = computed((): PageMaterial => ({
    list: data.value.list,
    drafts: data.value.drafts,
    isWide: isWide.value,
    now: now.value,
    timeZone: readTimeZone(),
  }))
  const state = shallowRef(
    openPage(material.value, {
      marks: data.value.savedMarks,
      marksInBrowser: marksInBrowser.value,
      project: savedProject.value,
    }),
  )
  const view = computed(() => viewPage(material.value, state.value, isProjectSaved.value))

  const change = (decide: (material: PageMaterial, state: PageState) => PageState) => {
    state.value = decide(material.value, state.value)
  }

  watch(isWide, () => change(fitToScreen))
  watch(data, ({ savedMarks }) => change((now, current) => adoptList(now, current, savedMarks)))
  watch(
    state,
    (current) => {
      marksInBrowser.value = chooseMarksForBrowser(material.value, current, marksInBrowser.value)
    },
    { immediate: true },
  )
  const { tryAgain } = useMarksOnServer(personId, state, (decide) =>
    change((now, current) => adoptMarks(now, current, decide(current))),
  )
  watch(
    () => state.value.project,
    (project) => {
      savedProject.value = project
    },
  )
  useTitle(() => view.value.tabTitle)
  const { returnToList } = useSteadyFocus(state, isWide)

  useBackButton(
    () => !isWide.value && view.value.question !== null,
    () => change(closeQuestion),
  )

  const copy = async (requestId: string, message: MessagePart, text: string) => {
    const outcome = await copyText(text)
    change((_, current) => rememberCopy(current, { requestId, ...message, outcome }))
  }

  return {
    view,
    isWide,
    copy,
    returnToList,
    chooseView: (name: ViewName) => change((now, current) => chooseView(now, current, name)),
    chooseProject: (project: string | null) => change((now, current) => chooseProject(now, current, project)),
    chooseStep: (step: StepFilter) => change((now, current) => chooseStep(now, current, step)),
    search: (words: string) => change((now, current) => searchFor(now, current, words)),
    goTo: (place: Partial<Place>) => change((now, current) => goTo(now, current, place)),
    select: (rowId: string) => change((_, current) => selectRow(current, rowId)),
    showQuestion: (questionId: string) => change((now, current) => showQuestion(now, current, questionId)),
    close: () => change(closeQuestion),
    act: ignoreDoubleClick((action: QuestionAction) => change((now, current) => takeAction(now, current, action))),
    stopNaming: () => change((_, current) => stopNaming(current)),
    savePerson: (name: string) => change((now, current) => savePerson(now, current, name)),
    undo: ignoreDoubleClick(() => change(undoLastChange)),
    keepTheirs: ignoreDoubleClick(() => change((now, current) => adoptMarks(now, current, keepTheirs(current)))),
    chooseMine: ignoreDoubleClick(() => change(chooseMine)),
    tryAgain,
    showNewQuestion: () => change(showNewQuestion),
    dismissNewQuestions: () => change((_, current) => dismissNewQuestions(current)),
    dismissNotice: () => change((_, current) => dismissNotice(current)),
  }
}
