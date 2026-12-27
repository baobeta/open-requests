import type { CopyResult } from '../../core/pageState.ts'

export const copyText = async (text: string): Promise<CopyResult['outcome']> => {
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}
