import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { createReport } from '@open-requests/sync/programLog'
import { collectLog } from '@open-requests/sync/testLog'
import {
  makeAccount,
  makeThread,
  openTestMailboxes,
  testSettings,
  type TestMailboxes,
} from '@open-requests/sync/testMailbox'
import { startWorker } from './startWorker.ts'

const MILLISECONDS_PER_MINUTE = 60_000
const LONGEST_WAIT = { timeout: 15_000, interval: 10 }
const LONGEST_TEST = { timeout: 30_000 }
const PAUSE_IN_MILLISECONDS = 50
const SECRET = 'marked-secret'
const ACCOUNT = { ...makeAccount('mia'), subject: SECRET, threads: [makeThread(SECRET)] }
const PRIVATE_WORDS = [SECRET, 'mia', '@']
const PARTS_OF_A_REPORT = ['level', 'time', 'event', 'text']

let world: TestMailboxes
beforeEach(async () => {
  world = await openTestMailboxes()
  world.passMinutes((Date.now() - Date.parse(world.readNow())) / MILLISECONDS_PER_MINUTE)
  await world.planNow(await world.signIn(ACCOUNT))
})
afterEach(() => world.close())

test.each([
  [
    'Google that refuses the permission with private words',
    async () => {
      world.google.behavior.answers['/token'] = { status: 400, body: { error: SECRET, error_description: SECRET } }
    },
  ],
  [
    'Google that answers with something else',
    async () => {
      world.google.behavior.answers['/gmail/v1/users/me/threads'] = {
        status: 404,
        body: { error: { message: SECRET } },
      }
    },
  ],
  ['a table that is gone', () => world.breakTable('gmail_connection')],
  ['a list of checks that is gone', () => world.breakTable('job')],
])('the log of the worker names no person and no email after %s', LONGEST_TEST, async (_name, breakSomething) => {
  await breakSomething()
  const { log, lines, reported } = collectLog()
  const worker = startWorker({
    people: { ...world.people, close: async () => {} },
    jobs: world.jobs,
    settings: testSettings,
    createReader: world.parts.createReader,
    longestPause: PAUSE_IN_MILLISECONDS,
    report: createReport(log),
  })
  await expect.poll(() => reported.length, LONGEST_WAIT).toBeGreaterThan(0)
  await worker.stop()
  expect(lines.filter((line) => PRIVATE_WORDS.some((word) => line.includes(word)))).toEqual([])
  expect(new Set(lines.map((line) => Object.keys(JSON.parse(line)).join()))).toEqual(
    new Set([PARTS_OF_A_REPORT.join()]),
  )
})
