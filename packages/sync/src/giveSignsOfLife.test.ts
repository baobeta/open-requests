import { expect, test } from 'vite-plus/test'
import type { SignOfLifeParts } from './giveSignsOfLife.ts'
import { giveSignsOfLife } from './giveSignsOfLife.ts'

const STARTED_AT = Date.parse('2026-11-20T09:00:00.000Z')
const SAVED = { outcome: 'saved' } as const

const runFor = async (rounds: number, save: SignOfLifeParts['jobs']['saveSignOfLife']) => {
  const stop = new AbortController()
  const reports: string[] = []
  let now = STARTED_AT
  let pauseCount = 0
  await giveSignsOfLife({
    jobs: { saveSignOfLife: save },
    readCurrentTime: () => new Date(now),
    pause: async (milliseconds) => {
      now += milliseconds
      pauseCount += 1
      if (pauseCount === rounds) stop.abort()
    },
    report: (text) => reports.push(text),
    signal: stop.signal,
  })
  return reports
}

test('the worker says at its start and every 30 seconds that it is alive', async () => {
  const signs: string[] = []
  const reports = await runFor(3, async (time) => {
    signs.push(time)
    return SAVED
  })
  expect(signs).toEqual(['2026-11-20T09:00:00.000Z', '2026-11-20T09:00:30.000Z', '2026-11-20T09:01:00.000Z'])
  expect(reports).toEqual([])
})

test('a database that does not answer is only reported, and the worker tries again', async () => {
  let tryCount = 0
  const reports = await runFor(3, async () => {
    tryCount += 1
    if (tryCount === 1) throw Object.assign(new Error('some-secret'), { code: 'ECONNREFUSED' })
    return tryCount === 2 ? { outcome: 'failed', reason: 'The disk is full' } : SAVED
  })
  expect(tryCount).toBe(3)
  expect(reports).toEqual([
    'The sign of life of the worker could not be saved (ECONNREFUSED)',
    'The sign of life of the worker could not be saved (The disk is full)',
  ])
})
