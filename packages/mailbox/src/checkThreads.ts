import type { Thread } from '@open-requests/core/mail'
import type { FinderAnswer, ThreadResult } from '@open-requests/core/questions'

export type QuestionFinder = (thread: Thread) => Promise<FinderAnswer>

const THREADS_AT_ONCE = 5

const checkThread = async (thread: Thread, findQuestions: QuestionFinder): Promise<ThreadResult> => {
  try {
    return { thread, answer: await findQuestions(thread) }
  } catch (error) {
    return { thread, answer: { outcome: 'failed', reason: error instanceof Error ? error.message : String(error) } }
  }
}

export const checkThreads = async (threads: Thread[], findQuestions: QuestionFinder): Promise<ThreadResult[]> => {
  const results: ThreadResult[] = []
  for (let start = 0; start < threads.length; start += THREADS_AT_ONCE) {
    const group = threads.slice(start, start + THREADS_AT_ONCE)
    results.push(...(await Promise.all(group.map((thread) => checkThread(thread, findQuestions)))))
  }
  return results
}
