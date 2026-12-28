import { useFetch } from '@vueuse/core'
import { computed } from 'vue'
import { DRAFTS_PATH, LIST_PATH } from '../../../core/localServer.ts'
import { readPageDrafts } from '../../../core/pageDrafts.ts'
import { readPageList } from '../../../core/pageList.ts'

export const usePageData = () => {
  const listAnswer = useFetch(LIST_PATH).text()
  const draftsAnswer = useFetch(DRAFTS_PATH).text()

  const isLoading = computed(() => !listAnswer.isFinished.value || !draftsAnswer.isFinished.value)
  const list = computed(() => (isLoading.value ? null : readPageList(listAnswer.data.value ?? '')))
  const drafts = computed(() => readPageDrafts(draftsAnswer.data.value ?? ''))
  const loadAgain = () => Promise.all([listAnswer.execute(), draftsAnswer.execute()])

  return { isLoading, list, drafts, loadAgain }
}
