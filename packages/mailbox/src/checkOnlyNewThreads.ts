import type { Failure } from '@open-requests/core/commandResult'
import type { FinderChoice } from '@open-requests/core/finder'
import type { Thread } from '@open-requests/core/mail'
import type { ThreadResult } from '@open-requests/core/questions'
import {
  chooseThreadsToCheck,
  describeReusedChecks,
  describeUnsavedChecks,
  nameStoredFinder,
  sortLikeThreads,
} from '@open-requests/core/threadChecks'
import type { Store } from '@open-requests/store/store'
import { hashThread } from '@open-requests/store/threadHash'
import { checkThreads, type QuestionFinder } from './checkThreads.ts'

export type StorageParts = { store: Store; readCurrentTime: () => Date; log: (message: string) => void }

export const checkOnlyNewThreads = async (
  threads: Thread[],
  finder: FinderChoice,
  findQuestions: QuestionFinder,
  { store, readCurrentTime, log }: StorageParts,
): Promise<{ outcome: 'checked'; results: ThreadResult[] } | Failure> => {
  const storedFinder = nameStoredFinder(finder)
  if (storedFinder === null) return { outcome: 'checked', results: await checkThreads(threads, findQuestions) }

  const savedThreads = await store.saveThreads(threads, readCurrentTime().toISOString())
  if (savedThreads.outcome === 'failed') return savedThreads
  const stored = await store.readChecks(storedFinder)
  if (stored.outcome === 'failed') return stored
  const hashedThreads = threads.map((thread) => ({ thread, contentHash: hashThread(thread) }))
  const { toCheck, known } = chooseThreadsToCheck(hashedThreads, stored.checks, storedFinder)
  log(describeReusedChecks(known.length, toCheck.length))

  const reasonsNotSaved: string[] = []
  const checkAndSave: QuestionFinder = async (thread) => {
    const result = await findQuestions(thread)
    if (result.outcome === 'failed') return result
    const saved = await store.saveCheck({
      threadId: thread.id,
      finder: storedFinder,
      contentHash: hashThread(thread),
      result,
      checkedAt: readCurrentTime().toISOString(),
    })
    if (saved.outcome === 'failed') reasonsNotSaved.push(saved.reason)
    return result
  }
  const newResults = await checkThreads(toCheck, checkAndSave)
  const [firstReason] = reasonsNotSaved
  if (firstReason !== undefined) log(describeUnsavedChecks(reasonsNotSaved.length, firstReason))
  return { outcome: 'checked', results: sortLikeThreads([...known, ...newResults], threads) }
}
