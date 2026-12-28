import { expect, test, vi } from 'vite-plus/test'
import { practiceCases } from '@open-requests/cases/practice'
import { THREAD_NOT_CHECKED } from '@open-requests/core/threadChecks'
import { checkThreads, type QuestionFinder } from './checkThreads.ts'

const threads = practiceCases.map(({ thread }) => thread)

test('returns one result per thread, in the same order', async () => {
  const results = await checkThreads(threads, async () => ({ outcome: 'checked', found: [] }), vi.fn())
  expect(results.map(({ thread }) => thread.id)).toEqual(threads.map(({ id }) => id))
})

test('one failing thread does not stop the others', async () => {
  const findQuestions: QuestionFinder = async ({ id }) => {
    if (id === threads[0]?.id) throw new Error('no connection')
    return { outcome: 'checked', found: [] }
  }
  const results = await checkThreads(threads.slice(0, 2), findQuestions, vi.fn())
  expect(results.map(({ answer }) => answer)).toEqual([THREAD_NOT_CHECKED, { outcome: 'checked', found: [] }])
})

test.each([
  ['an answer of the server', { status: 529 }, '529'],
  ['a lost connection', { cause: { code: 'ECONNRESET' } }, 'ECONNRESET'],
  ['something unknown', {}, 'unknown cause'],
])('after %s the page and the log never repeat the text of the error', async (_name, parts, cause) => {
  const report = vi.fn()
  const error = Object.assign(new Error('Anna asks: When is the visit?'), parts)
  const [result] = await checkThreads(threads.slice(0, 1), () => Promise.reject(error), report)
  expect(result?.answer).toEqual(THREAD_NOT_CHECKED)
  expect(report.mock.calls).toEqual([[`A conversation could not be checked (${cause})`]])
})
