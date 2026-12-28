import { randomUUID } from 'node:crypto'
import { link, readFile, rm, writeFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { nameCause } from './errorCause.ts'

export type HeldLock = { release: () => Promise<void> }

const PAUSE_BETWEEN_TRIES_IN_MILLISECONDS = 20

const didHappen = async (action: Promise<unknown>, codeOfExpectedFailure: string): Promise<boolean> => {
  try {
    await action
    return true
  } catch (error) {
    if (nameCause(error) === codeOfExpectedFailure) return false
    throw error
  }
}

const readOwner = async (path: string): Promise<string | null> => {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (nameCause(error) === 'ENOENT') return null
    throw error
  }
}

const isStillRunning = (owner: string): boolean => {
  const processId = Number.parseInt(owner, 10)
  if (Number.isNaN(processId)) return false
  try {
    return process.kill(processId, 0)
  } catch (error) {
    return nameCause(error) !== 'ESRCH'
  }
}

const removeIfOwnedBy = async (path: string, owner: string): Promise<void> => {
  if ((await readOwner(path)) === owner) await rm(path, { force: true })
}

const removeAbandonedLock = async (path: string): Promise<void> => {
  const owner = await readOwner(path)
  if (owner === null || isStillRunning(owner)) return
  const permissionToRemove = `${path}.removal`
  if (!(await didHappen(writeFile(permissionToRemove, '', { flag: 'wx' }), 'EEXIST'))) return
  try {
    await removeIfOwnedBy(path, owner)
  } finally {
    await rm(permissionToRemove, { force: true })
  }
}

export const takeLock = async (path: string, longestWaitInMilliseconds: number): Promise<HeldLock | null> => {
  const owner = `${process.pid} ${randomUUID()}`
  const signedFile = `${path}.${randomUUID()}`
  await writeFile(signedFile, owner, { flag: 'wx' })
  try {
    const lastTryAt = performance.now() + longestWaitInMilliseconds
    while (!(await didHappen(link(signedFile, path), 'EEXIST'))) {
      if (performance.now() > lastTryAt) return null
      await removeAbandonedLock(path)
      await wait(PAUSE_BETWEEN_TRIES_IN_MILLISECONDS)
    }
    return { release: () => removeIfOwnedBy(path, owner) }
  } finally {
    await rm(signedFile, { force: true })
  }
}
