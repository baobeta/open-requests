import { expect, test } from 'vite-plus/test'
import { practiceCases } from '@open-requests/cases/practice'
import { checkThreads } from './checkThreads.ts'

const threads = practiceCases.map(({ thread }) => thread)

test('returns one result per thread, in the same order', async () => {
  const results = await checkThreads(threads, async () => ({ outcome: 'checked', found: [] }))
  expect(results.map(({ thread }) => thread.id)).toEqual(threads.map(({ id }) => id))
})

test('one failing thread does not stop the others', async () => {
  const results = await checkThreads(threads.slice(0, 2), async ({ id }) => {
    if (id === threads[0]?.id) throw new Error('no connection')
    return { outcome: 'checked', found: [] }
  })
  expect(results.map(({ answer }) => answer)).toEqual([
    { outcome: 'failed', reason: 'no connection' },
    { outcome: 'checked', found: [] },
  ])
})
