import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { HEALTH_PATH, READY_PATH } from '@open-requests/core/health'
import { breakTable } from '@open-requests/sync/testMailbox'
import { createHealthQuestion } from './healthRoutes.ts'
import { mia, openTestWorld, tom, waitForFetch, type TestWorld } from './testWorld.ts'

const HOST_OF_A_PROBE = { host: '10.0.0.7:4310' }

let world: TestWorld
beforeEach(async () => {
  world = await openTestWorld()
})
afterEach(() => world.close())

const ask = async (url: string, server: FastifyInstance = world.server) => {
  const { statusCode, body } = await server.inject({ url, headers: HOST_OF_A_PROBE })
  return { statusCode, answer: JSON.parse(body) }
}

test('a running page says so to anybody, also when its database is broken', async () => {
  await breakTable(world.database, 'job')
  expect(await ask(HEALTH_PATH)).toEqual({ statusCode: 200, answer: { isRunning: true } })
})

test('a page with a database is ready, and says how long the oldest check has waited', async () => {
  expect(await ask(READY_PATH)).toEqual({ statusCode: 200, answer: { isReady: true, oldestDueCheckInSeconds: null } })
  const { browser } = await world.signInAs(mia)
  await waitForFetch(browser)
  world.passMinutes(17)
  expect(await ask(READY_PATH)).toEqual({ statusCode: 200, answer: { isReady: true, oldestDueCheckInSeconds: 120 } })
})

test('the answer is the same for one person and for two', async () => {
  await waitForFetch((await world.signInAs(mia)).browser)
  const answerForOne = await ask(READY_PATH)
  await waitForFetch((await world.signInAs(tom)).browser)
  expect(await ask(READY_PATH)).toEqual(answerForOne)
})

test('a page with a broken database is not ready, and only the log says why', async () => {
  await breakTable(world.database, 'job')
  expect(await ask(READY_PATH)).toEqual({ statusCode: 503, answer: { isReady: false, problem: 'database' } })
  expect(world.reported.filter((text) => text.includes(READY_PATH))).toEqual([
    expect.stringMatching(/^\/readyz could not be answered \(.*42P01/),
  ])
})

test('a page with an old database is not ready', async () => {
  const server = world.createServer({}, world.people, undefined, async () => ({ outcome: 'behind', missingCount: 1 }))
  expect(await ask(READY_PATH, server)).toEqual({
    statusCode: 503,
    answer: { isReady: false, problem: 'migrations' },
  })
  await server.close()
})

test('a page whose checks are badly late is not ready, and says how late they are', async () => {
  await waitForFetch((await world.signInAs(mia)).browser)
  world.passMinutes(61)
  expect(await ask(READY_PATH)).toEqual({
    statusCode: 503,
    answer: { isReady: false, problem: 'late-checks', oldestDueCheckInSeconds: 46 * 60 },
  })
})

test('a page that leaves the checks to a worker is ready only while the worker gives signs of life', async () => {
  const server = world.createServer({}, world.people, undefined, world.database.readState, 'worker')
  const withoutWorker = { statusCode: 503, answer: { isReady: false, problem: 'worker' } }
  expect(await ask(READY_PATH, server)).toEqual(withoutWorker)
  await world.jobs.saveSignOfLife(world.readNow())
  expect(await ask(READY_PATH, server)).toMatchObject({ statusCode: 200, answer: { isReady: true } })
  world.passMinutes(3)
  expect(await ask(READY_PATH, server)).toEqual(withoutWorker)
  expect(world.reported.at(-1)).toContain('The worker gave its last sign of life 180 seconds ago')
  await server.close()
})

test('many probes at the same moment are one question to the database', async () => {
  let questionCount = 0
  const askForReadiness = createHealthQuestion({
    readState: async () => {
      questionCount += 1
      return { outcome: 'current' }
    },
    readNextDue: async () => ({ outcome: 'read', nextDueAt: null }),
    readSignOfLife: null,
    settings: { checkEveryMinutes: 15 },
    readCurrentTime: () => new Date(),
  })
  await Promise.all([askForReadiness(), askForReadiness(), askForReadiness()])
  expect(questionCount).toBe(1)
  await askForReadiness()
  expect(questionCount).toBe(2)
})
