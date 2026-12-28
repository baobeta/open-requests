import { useStorage } from '@vueuse/core'
import { ref, watch } from 'vue'

export const MARKS_KEY = 'open-requests.marks'
export const PROJECT_KEY = 'open-requests.project'
const TRIAL_KEY = 'open-requests.trial'

const canSave = (): boolean => {
  try {
    localStorage.setItem(TRIAL_KEY, TRIAL_KEY)
    localStorage.removeItem(TRIAL_KEY)
    return true
  } catch {
    return false
  }
}

const isStored = (key: string, text: string | null): boolean => {
  try {
    return localStorage.getItem(key) === text
  } catch {
    return false
  }
}

export const useSavedChoices = () => {
  const isSaved = ref(canSave())
  const useSavedText = (key: string) =>
    useStorage<string | null>(key, null, undefined, {
      onError: () => {
        isSaved.value = false
      },
    })
  const marks = useSavedText(MARKS_KEY)
  const project = useSavedText(PROJECT_KEY)

  watch(
    [marks, project],
    () => {
      isSaved.value = isStored(MARKS_KEY, marks.value) && isStored(PROJECT_KEY, project.value)
    },
    { flush: 'post' },
  )
  return { marks, project, isSaved }
}
