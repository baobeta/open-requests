import { readFile } from 'node:fs/promises'
import type { SettingFile } from '@open-requests/core/serverSettings'
import { nameCause } from '@open-requests/store/errorCause'

export const readTokenKeyFile = async (
  environment: Record<string, string | undefined>,
): Promise<SettingFile | null> => {
  const path = environment.TOKEN_KEY_FILE?.trim() ?? ''
  if (path === '') return null
  try {
    return { outcome: 'read', text: await readFile(path, 'utf8') }
  } catch (error) {
    return { outcome: 'failed', reason: nameCause(error) }
  }
}
