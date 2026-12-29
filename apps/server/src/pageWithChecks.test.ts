import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { readAccountAnswer } from '@open-requests/core/accountMessages'
import { findPriceOfModel, type AiFinder } from '@open-requests/core/aiSpending'
import { SESSION_PATH } from '@open-requests/core/localServer'
import { CHECKS_NEED_WORKER, type JobState } from '@open-requests/core/mailboxCheck'
import { createGoogleSignIn } from '@open-requests/gmail/googleClient'
import { makeAccount, openTestMailboxes, testSettings, type TestMailboxes } from '@open-requests/sync/testMailbox'
import { collectLog } from '@open-requests/sync/testLog'
import { openPageWithChecks } from './pageWithChecks.ts'

const MODEL = 'claude-haiku-5-5'
const MILLISECONDS_PER_MINUTE = 60_000
const LONGEST_WAIT = { timeout: 15_000, interval: 10 }
const LONGEST_TEST = { timeout: 30_000 }
const SLOW_IN_MILLISECONDS = 100
const LONGER_THAN_THIS_TEST_IS_USED_IN_DAYS = 3_650
const PAUSE_IN_MILLISECONDS = 50

let world: TestMailboxes
let pageDirectory: string
beforeEach(async () => {
  world = await openTestMailboxes()
  world.passMinutes((Date.now() - Date.parse(world.readNow())) / MILLISECONDS_PER_MINUTE)
  pageDirectory = await mkdtemp(join(tmpdir(), 'open-requests-page-with-checks-'))
})
afterEach(async () => {
  await world.close()
  await rm(pageDirectory, { recursive: true })
})

const readJobOf = async (personId: string): Promise<JobState> => {
  const read = await world.jobs.readJob(personId)
  if (read.outcome !== 'read') throw new Error('No job')
  return read.job
}

const openPage = (isFolder: boolean, aiFinder: AiFinder | null = null) => {
  const { google, people, jobs, parts } = world
  const close = vi.fn(async () => {})
  const { log, reported } = collectLog()
  const page = openPageWithChecks({
    pageDirectory,
    settings: { ...testSettings, keepEmailsDays: LONGER_THAN_THIS_TEST_IS_USED_IN_DAYS, aiFinder },
    google: createGoogleSignIn(testSettings, google.addresses),
    createReader: parts.createReader,
    opened: { isFolder, readState: async () => ({ outcome: 'current' }), people: { ...people, close }, jobs },
    longestPause: PAUSE_IN_MILLISECONDS,
    log,
  })
  return { page, close, reported }
}

const signInWithPlannedCheck = async (): Promise<string> => {
  const personId = await world.signIn(makeAccount('mia'))
  await world.planNow(personId)
  return personId
}

test('with a database in a folder the page itself checks the emails', LONGEST_TEST, async () => {
  const personId = await signInWithPlannedCheck()
  const { page, reported } = openPage(true)
  expect(page.startChecks()).toBeNull()
  await vi.waitFor(async () => expect(await world.readThreadIds(personId)).toHaveLength(2), LONGEST_WAIT)
  await page.stop()
  expect(reported).toEqual([])
})

test(
  'with a Postgres server the page says that a worker is needed, and leaves the checks to it',
  LONGEST_TEST,
  async () => {
    const personId = await signInWithPlannedCheck()
    const { page, close } = openPage(false)
    expect(page.startChecks()).toBe(CHECKS_NEED_WORKER)
    await new Promise((resolve) => setTimeout(resolve, 3 * PAUSE_IN_MILLISECONDS))
    expect(await readJobOf(personId)).toMatchObject({ isAskedByPerson: true, lastTriedAt: null })
    await page.stop()
    expect(close).toHaveBeenCalledTimes(1)
  },
)

test('a page that stops first ends its running check and then closes the database', LONGEST_TEST, async () => {
  const personId = await signInWithPlannedCheck()
  world.google.behavior.delayInMilliseconds = SLOW_IN_MILLISECONDS
  const { page, close } = openPage(true)
  close.mockImplementation(async () => {
    expect(await readJobOf(personId)).toMatchObject({ lockedUntil: null, isAskedByPerson: true })
  })
  page.startChecks()
  await vi.waitFor(async () => expect((await readJobOf(personId)).lockedUntil).not.toBeNull(), LONGEST_WAIT)
  await page.stop()
  expect(close).toHaveBeenCalledTimes(1)
  expect(await world.readThreadIds(personId)).toEqual([])
})

test(
  'the sign-in screen says that emails go to Claude exactly when the setting chooses Claude',
  LONGEST_TEST,
  async () => {
    const price = findPriceOfModel(MODEL)
    if (price === null) throw new Error('No price')
    const aiFinder = { finder: MODEL, price, centsPerPersonAndDay: 1, centsPerDay: 1 }
    const answers = [openPage(false, aiFinder), openPage(false)].map(async ({ page }) => {
      const { body } = await page.server.inject({ url: SESSION_PATH, headers: { host: '127.0.0.1:4310' } })
      return readAccountAnswer(body)
    })
    expect(await Promise.all(answers)).toMatchObject([
      { emailUse: { isSentToClaude: true } },
      { emailUse: { isSentToClaude: false } },
    ])
  },
)
