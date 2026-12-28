import { mkdir, open, rm, stat } from 'node:fs/promises'
import { dirname } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

export type HeldLock = { release: () => Promise<void> }

const PAUSE_BETWEEN_TRIES_IN_MILLISECONDS = 20
const LONGEST_WAIT_IN_MILLISECONDS = 3000
const AGE_OF_ABANDONED_LOCK_IN_MILLISECONDS = 10_000

type LockFile = { identity: string; age: number }

const hasErrorCode = (error: unknown, code: string): boolean =>
  error instanceof Error && (error as NodeJS.ErrnoException).code === code

const createNewFile = async (path: string): Promise<boolean> => {
  try {
    const file = await open(path, 'wx')
    await file.close()
    return true
  } catch (error) {
    if (hasErrorCode(error, 'EEXIST')) return false
    throw error
  }
}

const readLockFile = async (path: string): Promise<LockFile | null> => {
  try {
    const { ino, mtimeMs } = await stat(path)
    return { identity: `${ino}-${Math.round(mtimeMs)}`, age: Date.now() - mtimeMs }
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) return null
    throw error
  }
}

const removeIfSame = async (path: string, identity: string | undefined): Promise<void> => {
  const lock = await readLockFile(path)
  if (lock !== null && lock.identity === identity) await rm(path, { force: true })
}

const removeAbandonedLock = async (path: string): Promise<void> => {
  const lock = await readLockFile(path)
  if (lock === null || lock.age < AGE_OF_ABANDONED_LOCK_IN_MILLISECONDS) return
  const permissionToRemove = `${path}.${lock.identity}`
  if (!(await createNewFile(permissionToRemove))) return
  try {
    await removeIfSame(path, lock.identity)
  } finally {
    await rm(permissionToRemove, { force: true })
  }
}

export const takeLock = async (path: string): Promise<HeldLock | null> => {
  await mkdir(dirname(path), { recursive: true })
  const lastTryAt = performance.now() + LONGEST_WAIT_IN_MILLISECONDS
  while (!(await createNewFile(path))) {
    if (performance.now() > lastTryAt) return null
    await removeAbandonedLock(path)
    await wait(PAUSE_BETWEEN_TRIES_IN_MILLISECONDS)
  }
  const ownLock = await readLockFile(path)
  return { release: () => removeIfSame(path, ownLock?.identity).catch(() => {}) }
}
