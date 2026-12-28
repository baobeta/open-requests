import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Failure } from '@open-requests/core/commandResult'
import { describeUnwrittenFile } from '@open-requests/core/gmailSignIn'

export const TOKEN_FILE = fileURLToPath(new URL('../../../data/mail/gmail-token.json', import.meta.url))
export const LAST_FETCH_FILE = fileURLToPath(new URL('../../../data/mail/last-fetch.json', import.meta.url))
export const THREADS_FILE = fileURLToPath(new URL('../../../data/mail/threads.json', import.meta.url))
export const DRAFTS_FILE = fileURLToPath(new URL('../../../data/drafts/drafts.json', import.meta.url))

const ONLY_OWNER_MAY_OPEN = 0o700
const ONLY_OWNER_MAY_READ = 0o600

const errorCodeOf = (error: unknown): string => (error as NodeJS.ErrnoException).code ?? 'unknown error'

export const readMailFile = async (path: string): Promise<string | null> => {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return null
  }
}

export const writeMailFile = async (path: string, text: string): Promise<{ outcome: 'saved' } | Failure> => {
  const temporaryPath = `${path}.${randomUUID()}.tmp`
  try {
    await mkdir(dirname(path), { recursive: true, mode: ONLY_OWNER_MAY_OPEN })
    await writeFile(temporaryPath, text, { mode: ONLY_OWNER_MAY_READ, flag: 'wx' })
    await rename(temporaryPath, path)
    return { outcome: 'saved' }
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => {})
    return { outcome: 'failed', reason: describeUnwrittenFile(path, errorCodeOf(error)) }
  }
}
