import { ref, shallowRef } from 'vue'
import { DRAFTS_PATH, LIST_PATH, MARKS_PATH } from '@open-requests/core/localServer'
import { readLoadedMarks, type LoadedMarks } from '@open-requests/core/markMessages'
import { readPageDrafts, type PageDrafts } from '@open-requests/core/pageDrafts'
import { readPageList, type PageList } from '@open-requests/core/pageList'
import { askServer, type ShownPerson } from './useServer.ts'

export type PageData = { list: PageList; drafts: PageDrafts; savedMarks: LoadedMarks }

const loadPageData = async (personId: ShownPerson): Promise<PageData | null> => {
  const [listAnswer, draftsAnswer, marksAnswer] = await Promise.all([
    askServer(LIST_PATH, personId),
    askServer(DRAFTS_PATH, personId),
    askServer(MARKS_PATH, personId),
  ])
  const list = readPageList(listAnswer.text ?? '')
  return list && { list, drafts: readPageDrafts(draftsAnswer.text ?? ''), savedMarks: readLoadedMarks(marksAnswer) }
}

export const usePageData = (personId: ShownPerson) => {
  const isLoading = ref(false)
  const data = shallowRef<PageData | null>(null)
  let latestLoad = 0

  const load = async () => {
    latestLoad += 1
    const thisLoad = latestLoad
    isLoading.value = true
    const loaded = await loadPageData(personId)
    if (thisLoad !== latestLoad) return
    data.value = loaded
    isLoading.value = false
  }

  return { isLoading, data, load }
}
