import { useClipboardItems } from '@vueuse/core'
import type { CopyResult } from '@open-requests/core/pageState'

export const useCopy = () => {
  const { copy, isSupported } = useClipboardItems()

  return async (text: string): Promise<CopyResult['outcome']> => {
    if (!isSupported.value) return 'failed'
    try {
      await copy([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }) })])
      return 'copied'
    } catch {
      return 'failed'
    }
  }
}
