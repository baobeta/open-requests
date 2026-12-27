import { DRAFTS_PATH, LIST_PATH } from '../../core/localServer.ts'
import { readPageDrafts, type PageDrafts } from '../../core/pageDrafts.ts'
import { readPageList, type PageList } from '../../core/pageList.ts'

const load = async (path: string): Promise<string> => {
  try {
    const response = await fetch(path)
    return response.ok ? await response.text() : ''
  } catch {
    return ''
  }
}

export const loadPage = async (): Promise<{ list: PageList | null; drafts: PageDrafts }> => {
  const [list, drafts] = await Promise.all([load(LIST_PATH), load(DRAFTS_PATH)])
  return { list: readPageList(list), drafts: readPageDrafts(drafts) }
}
