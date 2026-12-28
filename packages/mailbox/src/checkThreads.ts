import type { Thread } from '@open-requests/core/mail'
import type { FinderAnswer, ThreadResult } from '@open-requests/core/questions'
import { reportFailedCheck, THREAD_NOT_CHECKED } from '@open-requests/core/threadChecks'
import { nameCause } from '@open-requests/store/errorCause'

export type QuestionFinder = (thread: Thread) => Promise<FinderAnswer>

const THREADS_AT_ONCE = 5

type ReportFailure = (line: string) => void

const nameAnswerOfServer = (error: unknown): string | null =>
  error instanceof Error && 'status' in error && typeof error.status === 'number' ? String(error.status) : null

const checkThread = async (
  thread: Thread,
  findQuestions: QuestionFinder,
  reportFailure: ReportFailure,
): Promise<ThreadResult> => {
  try {
    return { thread, answer: await findQuestions(thread) }
  } catch (error) {
    reportFailure(reportFailedCheck(nameAnswerOfServer(error) ?? nameCause(error)))
    return { thread, answer: THREAD_NOT_CHECKED }
  }
}

export const checkThreads = async (
  threads: Thread[],
  findQuestions: QuestionFinder,
  reportFailure: ReportFailure,
): Promise<ThreadResult[]> => {
  const results: ThreadResult[] = []
  for (let start = 0; start < threads.length; start += THREADS_AT_ONCE) {
    const group = threads.slice(start, start + THREADS_AT_ONCE)
    results.push(...(await Promise.all(group.map((thread) => checkThread(thread, findQuestions, reportFailure)))))
  }
  return results
}
