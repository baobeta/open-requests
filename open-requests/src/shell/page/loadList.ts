import { LIST_PATH } from '../../core/localServer.ts'
import { readPageList, type PageList } from '../../core/pageList.ts'

export const loadList = async (): Promise<PageList | null> => {
  try {
    const response = await fetch(LIST_PATH)
    return response.ok ? readPageList(await response.text()) : null
  } catch {
    return null
  }
}
