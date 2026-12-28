import { useEventListener } from '@vueuse/core'
import { watch } from 'vue'
import { decideAfterBack, decideHistoryStep } from '@open-requests/core/backButton'

const OWN_STEP = { isQuestionOpen: true }

const hasOwnStep = (): boolean => history.state?.isQuestionOpen === true

const addStep = () => history.pushState({ ...history.state, ...OWN_STEP }, '')

const forgetStepBeforeReload = () => {
  if (hasOwnStep()) history.replaceState({ ...history.state, isQuestionOpen: false }, '')
}

export const useBackButton = (isListCovered: () => boolean, closeQuestion: () => void) => {
  forgetStepBeforeReload()
  let isRemovedByPage = false

  watch(isListCovered, (isCovered) => {
    const step = decideHistoryStep({ isListCovered: isCovered, hasOwnStep: hasOwnStep() })
    if (step === 'add-step') addStep()
    if (step === 'remove-step') {
      isRemovedByPage = true
      history.back()
    }
  })

  useEventListener('popstate', () => {
    const next = decideAfterBack({ isListCovered: isListCovered(), hasOwnStep: hasOwnStep(), isRemovedByPage })
    isRemovedByPage = false
    if (next === 'add-step') addStep()
    if (next === 'close-question') closeQuestion()
  })
}
