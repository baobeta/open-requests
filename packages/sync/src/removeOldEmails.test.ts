import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { keepRemovingOldEmails, type RemovalParts } from './removeOldEmails.ts'
import { makeAccount, makeEmail, openTestMailboxes, testSettings, type TestMailboxes } from './testMailbox.ts'
import { checkMailbox } from './checkMailbox.ts'

const MINUTES_PER_DAY = 24 * 60
const ONE_DAY_IN_MILLISECONDS = MINUTES_PER_DAY * 60_000
const ONE_MINUTE_IN_MILLISECONDS = 60_000
const NOTHING_REMOVED = { outcome: 'removed', count: 0 } as const
const failed = { outcome: 'failed', reason: 'The disk is full' } as const

let world: TestMailboxes
beforeEach(async () => {
  world = await openTestMailboxes()
})
afterEach(() => world.close())

const runFor = async (rounds: number, change: Partial<RemovalParts['people']> = {}) => {
  const stop = new AbortController()
  const pauses: number[] = []
  const reports: string[] = []
  await keepRemovingOldEmails({
    people: { ...world.people, ...change },
    settings: testSettings,
    readCurrentTime: world.parts.readCurrentTime,
    pause: async (milliseconds) => {
      pauses.push(milliseconds)
      world.passMinutes(milliseconds / ONE_MINUTE_IN_MILLISECONDS)
      if (pauses.length === rounds) stop.abort()
    },
    report: (line) => reports.push(line),
    signal: stop.signal,
  })
  return { pauses, reports }
}

test('emails leave the database when their time is over, without a check and without a person', async () => {
  const personId = await world.signIn(makeAccount('mia'))
  await world.planNow(personId)
  await checkMailbox(await world.takeJob(), world.parts)
  const ofMia = await world.readThreadIds(personId)
  world.passMinutes(testSettings.keepEmailsDays * MINUTES_PER_DAY - 20 * MINUTES_PER_DAY)
  await runFor(1)
  expect(await world.readThreadIds(personId)).toEqual(ofMia)
  expect(await runFor(3)).toEqual({ pauses: Array.from({ length: 3 }, () => ONE_DAY_IN_MILLISECONDS), reports: [] })
  expect(await world.readThreadIds(personId)).toEqual([])
  expect((await world.readLastFetch(personId)).threadIds).toEqual([])
})

test('a conversation stays while its last email is new, also when nobody can read a text in that email', async () => {
  const mia = makeAccount('mia')
  world.passMinutes((testSettings.keepEmailsDays - 10) * MINUTES_PER_DAY)
  const personId = await world.signIn(mia)
  const picture = { ...makeEmail('picture', ''), sentAt: world.readNow() }
  world.google.openMailbox(mia).addEmail('visit-of-mia', picture)
  await world.planNow(personId)
  await checkMailbox(await world.takeJob(), world.parts)
  await runFor(1)
  expect(await world.readThreadIds(personId)).toEqual(['visit-of-mia'])
})

test('the files are cleaned only after something was removed', async () => {
  const removeTraces = vi.fn(async () => ({ outcome: 'saved' as const }))
  await runFor(1, { removeTraces, removeOldThreads: async () => NOTHING_REMOVED })
  expect(removeTraces).not.toHaveBeenCalled()
  await runFor(1, { removeTraces, removeOldThreads: async () => ({ outcome: 'removed', count: 2 }) })
  expect(removeTraces).toHaveBeenCalledTimes(1)
})

test('a database that does not answer is asked again after a minute, and the log says so', async () => {
  const answers = [failed, NOTHING_REMOVED]
  const removeOldThreads = async () => answers.shift() ?? NOTHING_REMOVED
  expect(await runFor(2, { removeOldThreads })).toEqual({
    pauses: [ONE_MINUTE_IN_MILLISECONDS, ONE_DAY_IN_MILLISECONDS],
    reports: ['The old emails could not be removed (The disk is full)'],
  })
})

test('files that could not be cleaned are named in the log', async () => {
  const { reports } = await runFor(1, {
    removeOldThreads: async () => ({ outcome: 'removed', count: 1 }),
    removeTraces: async () => failed,
  })
  expect(reports).toEqual([expect.stringContaining('The disk is full')])
})

test('an error that nobody expected does not end the program', async () => {
  const { reports, pauses } = await runFor(1, {
    removeOldThreads: () => Promise.reject(Object.assign(new Error('some-secret'), { code: 'EACCES' })),
  })
  expect(reports).toEqual(['The old emails could not be removed (EACCES)'])
  expect(pauses).toEqual([ONE_MINUTE_IN_MILLISECONDS])
})
