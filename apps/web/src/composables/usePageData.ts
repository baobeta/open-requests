import { ref, shallowRef } from 'vue'
import { DRAFTS_PATH, LIST_PATH, MARKS_PATH } from '@open-requests/core/localServer'
import { readLoadedMarks, type LoadedMarks, type ServerAnswer } from '@open-requests/core/markMessages'
import { readPageDrafts, type PageDrafts } from '@open-requests/core/pageDrafts'
import { readPageList, type PageList } from '@open-requests/core/pageList'
import { askServer, type ShownPerson } from './useServer.ts'

export type PageData = { list: PageList; drafts: PageDrafts; savedMarks: LoadedMarks }

type LoadedPage = { outcome: 'loaded'; data: PageData } | { outcome: 'failed'; answer: ServerAnswer }

const loadPageData = async (personId: ShownPerson): Promise<LoadedPage> => {
  const [listAnswer, draftsAnswer, marksAnswer] = await Promise.all([
    askServer(LIST_PATH, personId),
    askServer(DRAFTS_PATH, personId),
    askServer(MARKS_PATH, personId),
  ])
  const list = readPageList(listAnswer.text ?? '')
  if (list === null) return { outcome: 'failed', answer: listAnswer }
  const isSignedIn = personId !== null
  const drafts = readPageDrafts(draftsAnswer.text ?? '', isSignedIn)
  return { outcome: 'loaded', data: { list, drafts, savedMarks: readLoadedMarks(marksAnswer, isSignedIn) } }
}

export const usePageData = (personId: ShownPerson) => {
  const isLoading = ref(false)
  const data = shallowRef<PageData | null>(null)
  const failedAnswer = shallowRef<ServerAnswer | null>(null)
  let latestLoad = 0

  const load = async () => {
    latestLoad += 1
    const thisLoad = latestLoad
    isLoading.value = true
    const loaded = await loadPageData(personId)
    if (thisLoad !== latestLoad) return
    if (loaded.outcome === 'loaded') data.value = loaded.data
    failedAnswer.value = loaded.outcome === 'failed' ? loaded.answer : null
    isLoading.value = false
  }

  return { isLoading, data, failedAnswer, load }
}
