import { useStorage } from '@vueuse/core'
import { ref } from 'vue'

export const MARKS_KEY = 'open-requests.marks'
export const PROJECT_KEY = 'open-requests.project'

export const useSavedChoices = () => {
  const isSaved = ref(true)
  const saveText = (key: string) =>
    useStorage<string | null>(key, null, undefined, {
      onError: () => {
        isSaved.value = false
      },
    })
  return { marks: saveText(MARKS_KEY), project: saveText(PROJECT_KEY), isSaved }
}
