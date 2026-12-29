import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { checkMailbox } from './checkMailbox.ts'
import { startMailboxChecks } from './startMailboxChecks.ts'
import { makeAccount, openTestMailboxes, testSettings, type TestMailboxes } from './testMailbox.ts'

const MINUTES_PER_DAY = 24 * 60
const LONGEST_PAUSE_IN_MILLISECONDS = 1_000

let world: TestMailboxes
beforeEach(async () => {
  world = await openTestMailboxes()
})
afterEach(async () => {
  vi.useRealTimers()
  await world.close()
})

test('a program that checks mailboxes also deletes the old conversations of a person who does not come any more', async () => {
  const personId = await world.signIn(makeAccount('mia'))
  await world.planNow(personId)
  await checkMailbox(await world.takeJob(), world.parts)
  expect(await world.readThreadIds(personId)).toHaveLength(2)
  world.passMinutes(testSettings.keepEmailsDays * MINUTES_PER_DAY)
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(world.readNow()) })
  const reports: string[] = []
  const { people, jobs, parts } = world
  const checks = startMailboxChecks({
    people,
    jobs,
    settings: testSettings,
    createReader: parts.createReader,
    longestPause: LONGEST_PAUSE_IN_MILLISECONDS,
    report: (line) => reports.push(line),
  })
  try {
    await vi.waitFor(async () => expect(await world.readThreadIds(personId)).toEqual([]))
  } finally {
    await checks.stop()
  }
  expect(reports).toEqual([])
})
