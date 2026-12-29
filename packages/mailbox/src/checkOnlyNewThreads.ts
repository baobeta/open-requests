import type { Failure } from '@open-requests/core/commandResult'
import type { FinderChoice } from '@open-requests/core/finder'
import type { Thread } from '@open-requests/core/mail'
import { judgeRefusals } from '@open-requests/core/claudeCall'
import type { ThreadResult } from '@open-requests/core/questions'
import {
  chooseThreadsToCheck,
  describeReusedChecks,
  describeUnsavedChecks,
  isRefusal,
  mustStore,
  nameStoredFinder,
  sortLikeThreads,
  type StoredAnswer,
} from '@open-requests/core/threadChecks'
import type { Store } from '@open-requests/store/store'
import { hashThread } from '@open-requests/store/hashes'
import { checkThreads, type QuestionFinder } from './checkThreads.ts'

export type StorageParts = {
  store: Store
  readCurrentTime: () => Date
  log: (message: string) => void
  reportFailure: (message: string) => void
  areThreadsSaved?: boolean
}

export const checkOnlyNewThreads = async (
  threads: Thread[],
  finder: FinderChoice,
  findQuestions: QuestionFinder,
  { store, readCurrentTime, log, reportFailure, areThreadsSaved = false }: StorageParts,
): Promise<{ outcome: 'checked'; results: ThreadResult[] } | Failure> => {
  const storedFinder = nameStoredFinder(finder)
  if (storedFinder === null)
    return { outcome: 'checked', results: await checkThreads(threads, findQuestions, reportFailure) }

  if (!areThreadsSaved) {
    const savedThreads = await store.saveThreads(threads, readCurrentTime().toISOString())
    if (savedThreads.outcome === 'failed') return savedThreads
  }
  const stored = await store.readChecks(storedFinder)
  if (stored.outcome === 'failed') return stored
  const addHash = (thread: Thread) => ({ thread, contentHash: hashThread(thread) })
  const { toCheck, known } = chooseThreadsToCheck(threads.map(addHash), stored.checks, storedFinder, readCurrentTime())
  log(describeReusedChecks(known.length, toCheck.length))

  const reasonsNotSaved: string[] = []
  const save = async (thread: Thread, result: StoredAnswer): Promise<void> => {
    const saved = await store.saveCheck({
      threadId: thread.id,
      finder: storedFinder,
      contentHash: hashThread(thread),
      result,
      checkedAt: readCurrentTime().toISOString(),
    })
    if (saved.outcome === 'failed') reasonsNotSaved.push(saved.reason)
  }
  const checkOnce: QuestionFinder = async (thread) => {
    const latest = await store.readChecks(storedFinder)
    if (latest.outcome === 'failed') return latest
    const { known: checkedByOthers } = chooseThreadsToCheck(
      [addHash(thread)],
      latest.checks,
      storedFinder,
      readCurrentTime(),
    )
    const [checkedByOther] = checkedByOthers
    if (checkedByOther) return checkedByOther.answer
    const result = await findQuestions(thread)
    if (mustStore(result) && !isRefusal(result)) await save(thread, result)
    return result
  }
  const newResults = judgeRefusals(await checkThreads(toCheck, checkOnce, reportFailure))
  for (const { thread, answer } of newResults) if (mustStore(answer) && isRefusal(answer)) await save(thread, answer)
  const [firstReason] = reasonsNotSaved
  if (firstReason !== undefined) log(describeUnsavedChecks(reasonsNotSaved.length, firstReason))
  return { outcome: 'checked', results: sortLikeThreads([...known, ...newResults], threads) }
}
