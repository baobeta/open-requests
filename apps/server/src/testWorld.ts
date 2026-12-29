import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { FastifyInstance, LightMyRequestResponse } from 'fastify'
import { vi } from 'vite-plus/test'
import { readAccountAnswer, type AccountAnswer } from '@open-requests/core/accountMessages'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import { LIST_PATH, SESSION_PATH } from '@open-requests/core/localServer'
import type { CheckingProgram } from '@open-requests/core/mailboxCheck'
import { readPageList, type PageList } from '@open-requests/core/pageList'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { startFakeGoogle, type FakeAccount, type FakeGoogle } from '@open-requests/gmail/fakeGoogle'
import { createGmailReader, createGoogleSignIn } from '@open-requests/gmail/googleClient'
import { hashSecret } from '@open-requests/store/hashes'
import { openInMemoryDatabase, type Database } from '@open-requests/store/openDatabase'
import type { Jobs } from '@open-requests/store/jobs'
import type { People } from '@open-requests/store/people'
import { createJobs } from '@open-requests/store/postgresJobs'
import { createPeople } from '@open-requests/store/postgresPeople'
import { checkMailbox } from '@open-requests/sync/checkMailbox'
import { createReport } from '@open-requests/sync/programLog'
import { startChecks, type Checks } from '@open-requests/sync/startChecks'
import { collectLog } from '@open-requests/sync/testLog'
import { createPageServerWithSignIn, type PageServerWithSignInParts } from './pageServer.ts'
import { createTestBrowser, PUBLIC_ADDRESS, type TestBrowser } from './testBrowser.ts'

export const SESSION = '__Host-session'
export const ATTEMPT = '__Host-sign-in'
export const STARTED_AT = '2026-11-20T09:00:00.000Z'
export const PAGE = '<h1>Page</h1>'

const MILLISECONDS_PER_MINUTE = 60_000
const UNTIL_A_CLICK_IN_MILLISECONDS = 60 * MILLISECONDS_PER_MINUTE
const WHOLE_INTERVAL = 1
const LONGEST_FETCH_IN_MILLISECONDS = 5_000

export const testSettings: ServerSettings = {
  client: { clientId: 'some-id', clientSecret: 'some-secret' },
  publicAddress: PUBLIC_ADDRESS,
  listenAddress: '127.0.0.1',
  tokenKey: Buffer.alloc(32, 1).toString('base64'),
  tokenKeyBefore: null,
  signInAddresses: ['mia@mail.example', 'tom@mail.example'],
  label: 'Clients',
  firmDomain: null,
  checkEveryMinutes: 15,
  keepEmailsDays: 90,
  inventedGoogle: null,
  trustedProxies: [],
  aiFinder: null,
}

const makeAccount = (name: string): FakeAccount => {
  const own = { name, address: `${name}@mail.example` }
  const { thread } = makeCase(`visit-of-${name}`, 'direct', 'Visit', [
    { day: '2026-11-02', from: inventedPeople.anna, to: [own], body: `When is the visit of ${name}?` },
  ])
  return { subject: `subject-of-${name}`, address: own.address, threads: [thread] }
}

export const mia = makeAccount('mia')
export const tom = makeAccount('tom')
export const eve = makeAccount('eve')

export type TestWorld = {
  database: Database
  people: People
  jobs: Jobs
  google: FakeGoogle
  reported: string[]
  logged: string[]
  server: FastifyInstance
  readNow: () => string
  passMinutes: (minutes: number) => void
  createServer: (
    change?: Partial<ServerSettings>,
    people?: People,
    makeFinder?: PageServerWithSignInParts['makeFinder'],
    readState?: Database['readState'],
    checkingProgram?: CheckingProgram,
  ) => FastifyInstance
  signInAs: (account: FakeAccount) => Promise<{ browser: TestBrowser; answer: LightMyRequestResponse }>
  personIdOf: (browser: TestBrowser) => Promise<string>
  close: () => Promise<void>
}

export const openStartedDatabase = async (): Promise<Database> => {
  const database = openInMemoryDatabase()
  const opened = await database.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  await opened.release()
  return database
}

export const openTestWorld = async (): Promise<TestWorld> => {
  const pageDirectory = await mkdtemp(join(tmpdir(), 'open-requests-sign-in-'))
  await writeFile(join(pageDirectory, 'index.html'), PAGE)
  const database = await openStartedDatabase()
  const people = createPeople(database)
  const jobs = createJobs(database)
  const startedChecks: Checks[] = []
  const google = await startFakeGoogle(testSettings.client, mia)
  const { log, lines, reported } = collectLog()
  let now = new Date(STARTED_AT)
  const readCurrentTime = () => now

  const startChecksOf = (settings: ServerSettings, peopleOfServer: People): Checks => {
    const started = startChecks({
      jobs,
      settings,
      readCurrentTime,
      longestPause: UNTIL_A_CLICK_IN_MILLISECONDS,
      pause: (milliseconds, signal) => wait(milliseconds, undefined, { signal }),
      chooseOffset: () => WHOLE_INTERVAL,
      report: createReport(log),
      check: (job, signal) =>
        checkMailbox(job, {
          people: peopleOfServer,
          jobs,
          settings,
          createReader: (refreshToken) => createGmailReader(settings.client, refreshToken, google.addresses),
          pause: async () => {},
          readCurrentTime,
          signal,
        }),
    })
    startedChecks.push(started)
    return started
  }

  const createServer: TestWorld['createServer'] = (
    change = {},
    peopleOfServer = people,
    makeFinder,
    readState = database.readState,
    checkingProgram = 'page',
  ) => {
    const settings = { ...testSettings, ...change }
    const checks = startChecksOf(settings, peopleOfServer)
    const server = createPageServerWithSignIn({
      pageDirectory,
      readCurrentTime,
      readState,
      log,
      settings,
      google: createGoogleSignIn(settings, google.addresses),
      people: peopleOfServer,
      jobs,
      checks,
      checkingProgram,
      makeFinder,
    })
    server.addHook('onClose', checks.stop)
    return server
  }

  const world: TestWorld = {
    database,
    people,
    jobs,
    google,
    reported,
    logged: lines,
    server: createServer(),
    readNow: () => now.toISOString(),
    passMinutes: (minutes) => {
      now = new Date(now.getTime() + minutes * MILLISECONDS_PER_MINUTE)
    },
    createServer,
    signInAs: async (account) => {
      google.behavior.account = account
      const browser = createTestBrowser(world.server)
      return { browser, answer: await browser.signIn() }
    },
    personIdOf: async ({ cookies }) => {
      const read = await people.readSession(hashSecret(cookies.get(SESSION) ?? ''))
      if (read.outcome !== 'read') throw new Error('No session')
      return read.person.personId
    },
    close: async () => {
      await world.server.close()
      await Promise.all(startedChecks.map((checks) => checks.stop()))
      await google.close()
      await database.close()
      await rm(pageDirectory, { recursive: true })
    },
  }
  return world
}

export type SignedInAccount = Extract<AccountAnswer, { outcome: 'signed-in' }>

export const readAccount = async ({ open }: TestBrowser): Promise<SignedInAccount> => {
  const answer = readAccountAnswer((await open(SESSION_PATH)).body)
  if (answer?.outcome !== 'signed-in') throw new Error('Not signed in')
  return answer
}

export const waitForFetch = (
  browser: TestBrowser,
  longestWait = LONGEST_FETCH_IN_MILLISECONDS,
): Promise<SignedInAccount> =>
  vi.waitFor(
    async () => {
      const account = await readAccount(browser)
      if (account.mailbox.isFetching) throw new Error('Still fetching')
      return account
    },
    { timeout: longestWait },
  )

export const readList = async ({ open }: TestBrowser): Promise<PageList> => {
  const list = readPageList((await open(LIST_PATH)).body)
  if (list === null) throw new Error('No list')
  return list
}
