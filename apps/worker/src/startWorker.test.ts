import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import type { JobState } from '@open-requests/core/mailboxCheck'
import { makeAccount, openTestMailboxes, testSettings, type TestMailboxes } from '@open-requests/sync/testMailbox'
import { startWorker } from './startWorker.ts'

const MILLISECONDS_PER_MINUTE = 60_000
const LONGEST_WAIT = { timeout: 15_000, interval: 10 }
const LONGEST_TEST = { timeout: 30_000 }
const SLOW_IN_MILLISECONDS = 100
const LONGER_THAN_THIS_TEST_IS_USED_IN_DAYS = 3_650
const PAUSE_IN_MILLISECONDS = 50

let world: TestMailboxes
beforeEach(async () => {
  world = await openTestMailboxes()
  world.passMinutes((Date.now() - Date.parse(world.readNow())) / MILLISECONDS_PER_MINUTE)
})
afterEach(() => world.close())

const readJobOf = async (personId: string): Promise<JobState> => {
  const read = await world.jobs.readJob(personId)
  if (read.outcome !== 'read') throw new Error('No job')
  return read.job
}

const startWith = (close: () => Promise<void>) =>
  startWorker({
    people: { ...world.people, close },
    jobs: world.jobs,
    settings: { ...testSettings, keepEmailsDays: LONGER_THAN_THIS_TEST_IS_USED_IN_DAYS },
    createReader: world.parts.createReader,
    longestPause: PAUSE_IN_MILLISECONDS,
    report: vi.fn(),
  })

test('the worker checks the emails that are due, and closes the database when it stops', LONGEST_TEST, async () => {
  const personId = await world.signIn(makeAccount('mia'))
  await world.planNow(personId)
  const close = vi.fn(async () => {})
  const worker = startWith(close)
  await vi.waitFor(async () => expect(await world.readThreadIds(personId)).toHaveLength(2), LONGEST_WAIT)
  expect(await world.jobs.readSignOfLife()).toEqual({ outcome: 'read', aliveAt: expect.any(String) })
  await worker.stop()
  expect(close).toHaveBeenCalledTimes(1)
})

test('a worker that stops first gives its running check back and then closes the database', LONGEST_TEST, async () => {
  const personId = await world.signIn(makeAccount('mia'))
  await world.planNow(personId)
  world.google.behavior.delayInMilliseconds = SLOW_IN_MILLISECONDS
  const seenAtClose: JobState[] = []
  const worker = startWith(async () => {
    seenAtClose.push(await readJobOf(personId))
  })
  await vi.waitFor(async () => expect((await readJobOf(personId)).lockedUntil).not.toBeNull(), LONGEST_WAIT)
  await worker.stop()
  expect(seenAtClose).toMatchObject([{ lockedUntil: null, isAskedByPerson: true }])
  expect(await world.readThreadIds(personId)).toEqual([])
})
