import { useFetch } from '@vueuse/core'
import { computed } from 'vue'
import { DRAFTS_PATH, LIST_PATH, MARKS_PATH } from '@open-requests/core/localServer'
import { readLoadedMarks } from '@open-requests/core/markMessages'
import { readPageDrafts } from '@open-requests/core/pageDrafts'
import { readPageList } from '@open-requests/core/pageList'

export const usePageData = () => {
  const listAnswer = useFetch(LIST_PATH).text()
  const draftsAnswer = useFetch(DRAFTS_PATH).text()

  const marksAnswer = useFetch(MARKS_PATH).text()

  const answers = [listAnswer, draftsAnswer, marksAnswer]
  const isLoading = computed(() => answers.some(({ isFinished }) => !isFinished.value))
  const list = computed(() => (isLoading.value ? null : readPageList(listAnswer.data.value ?? '')))
  const drafts = computed(() => readPageDrafts(draftsAnswer.data.value ?? ''))
  const savedMarks = computed(() =>
    readLoadedMarks({ status: marksAnswer.statusCode.value, text: marksAnswer.data.value }),
  )
  const loadAgain = () => Promise.all(answers.map(({ execute }) => execute()))

  return { isLoading, list, drafts, savedMarks, loadAgain }
}
