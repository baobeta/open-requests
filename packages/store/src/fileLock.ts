import { randomUUID } from 'node:crypto'
import { link, lstat, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { nameRemovalFile } from '@open-requests/core/storeFailure'
import { nameCause } from './errorCause.ts'

export type LockAnswer =
  | { outcome: 'taken'; release: () => Promise<void> }
  | { outcome: 'busy' }
  | { outcome: 'not-a-lock-file' }

const RANDOM_ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const RANDOM_ENDING = new RegExp(`^\\.${RANDOM_ID}$`)
const COMPLETE_OWNER = new RegExp(`^\\d+ ${RANDOM_ID}$`)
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

const isInTheWay = async (path: string): Promise<boolean> => {
  try {
    return !(await lstat(path)).isFile()
  } catch (error) {
    if (nameCause(error) === 'ENOENT') return false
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
  const permissionToRemove = nameRemovalFile(path)
  if (!(await didHappen(writeFile(permissionToRemove, '', { flag: 'wx' }), 'EEXIST'))) return
  try {
    await removeIfOwnedBy(path, owner)
  } finally {
    await rm(permissionToRemove, { force: true })
  }
}

const removeFilesOfEndedPrograms = async (path: string): Promise<void> => {
  const lockName = basename(path)
  const entries = await readdir(dirname(path), { withFileTypes: true })
  const signedFiles = entries.filter(
    (entry) =>
      entry.isFile() && entry.name.startsWith(lockName) && RANDOM_ENDING.test(entry.name.slice(lockName.length)),
  )
  for (const { name } of signedFiles) {
    const signedFile = join(dirname(path), name)
    const owner = await readOwner(signedFile)
    if (owner !== null && COMPLETE_OWNER.test(owner) && !isStillRunning(owner)) await rm(signedFile, { force: true })
  }
}

export const takeLock = async (path: string, longestWaitInMilliseconds: number): Promise<LockAnswer> => {
  await removeFilesOfEndedPrograms(path)
  const owner = `${process.pid} ${randomUUID()}`
  const signedFile = `${path}.${randomUUID()}`
  await writeFile(signedFile, owner, { flag: 'wx' })
  try {
    const lastTryAt = performance.now() + longestWaitInMilliseconds
    while (!(await didHappen(link(signedFile, path), 'EEXIST'))) {
      if (await isInTheWay(path)) return { outcome: 'not-a-lock-file' }
      if (performance.now() > lastTryAt) return { outcome: 'busy' }
      await removeAbandonedLock(path)
      await wait(PAUSE_BETWEEN_TRIES_IN_MILLISECONDS)
    }
    return { outcome: 'taken', release: () => removeIfOwnedBy(path, owner) }
  } finally {
    await rm(signedFile, { force: true })
  }
}
