import { sql } from 'drizzle-orm'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import type { Email, Thread } from '@open-requests/core/mail'
import type { FetchOfPerson, GmailConnection } from '@open-requests/core/people'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { startFakeGoogle, type FakeAccount, type FakeGoogle } from '@open-requests/gmail/fakeGoogle'
import { createGmailReader, createGoogleSignIn } from '@open-requests/gmail/googleClient'
import type { Jobs, TakenJob } from '@open-requests/store/jobs'
import { openInMemoryDatabase, useAndRelease, type Database } from '@open-requests/store/openDatabase'
import type { People } from '@open-requests/store/people'
import { createJobs } from '@open-requests/store/postgresJobs'
import { createPeople } from '@open-requests/store/postgresPeople'
import { sealToken } from '@open-requests/store/sealedToken'
import type { CheckParts } from './checkMailbox.ts'

const MILLISECONDS_PER_MINUTE = 60_000
const STARTED_AT = '2026-11-20T09:00:00.000Z'
const KEY_LENGTH_IN_BYTES = 32

const { anna } = inventedPeople

export const testSettings: ServerSettings = {
  client: { clientId: 'some-id', clientSecret: 'some-secret' },
  publicAddress: 'http://127.0.0.1:4310',
  listenAddress: '127.0.0.1',
  tokenKey: Buffer.alloc(KEY_LENGTH_IN_BYTES, 1).toString('base64'),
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

export const makeThread = (id: string): Thread =>
  makeCase(id, 'direct', 'Visit', [{ day: '2026-11-02', from: anna, to: [], body: `When is ${id}?` }]).thread

export const makeEmail = (id: string, body: string): Email => ({
  id,
  sentAt: '2026-11-03T09:00:00.000Z',
  from: anna,
  to: [],
  cc: [],
  subject: 'Visit',
  body,
})

export const makeAccount = (name: string): FakeAccount => ({
  subject: `subject-of-${name}`,
  address: `${name}@mail.example`,
  threads: [makeThread(`visit-of-${name}`), makeThread(`fence-of-${name}`)],
})

export type TestMailboxes = {
  breakTable: (name: string) => Promise<void>
  google: FakeGoogle
  people: People
  jobs: Jobs
  parts: CheckParts
  readNow: () => string
  passMinutes: (minutes: number) => void
  askForToken: (account: FakeAccount) => Promise<string>
  signIn: (account: FakeAccount) => Promise<string>
  planNow: (personId: string) => Promise<void>
  takeJob: () => Promise<TakenJob>
  readConnection: (personId: string) => Promise<GmailConnection>
  readLastFetch: (personId: string) => Promise<FetchOfPerson>
  readThreadIds: (personId: string) => Promise<string[]>
  close: () => Promise<void>
}

export const breakTable = async (database: Database, name: string): Promise<void> => {
  const opened = await database.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  await useAndRelease(opened, (queries) => queries.execute(sql`alter table ${sql.identifier(name)} rename to broken`))
}

export const openTestMailboxes = async (): Promise<TestMailboxes> => {
  const database = openInMemoryDatabase()
  const people = createPeople(database)
  const jobs = createJobs(database)
  const google = await startFakeGoogle(testSettings.client, makeAccount('mia'))
  const googleSignIn = createGoogleSignIn(testSettings, google.addresses)
  let now = new Date(STARTED_AT)
  const readNow = (): string => now.toISOString()

  const askForToken: TestMailboxes['askForToken'] = async (account) => {
    google.behavior.account = account
    const started = await googleSignIn.start(true)
    const { headers } = await fetch(started.address, { redirect: 'manual' })
    const code = new URL(headers.get('location') ?? '').searchParams.get('code') ?? ''
    const finished = await googleSignIn.finish(code, started)
    if (finished.outcome === 'refused' || finished.refreshToken === null) throw new Error('No permission')
    return finished.refreshToken
  }

  const readConnection: TestMailboxes['readConnection'] = async (personId) => {
    const read = await people.readConnection(personId)
    if (read.outcome !== 'read') throw new Error('No connection')
    return read.connection
  }

  return {
    breakTable: (name) => breakTable(database, name),
    google,
    people,
    jobs,
    parts: {
      people,
      jobs,
      settings: testSettings,
      createReader: (refreshToken) => createGmailReader(testSettings.client, refreshToken, google.addresses),
      pause: async () => {},
      readCurrentTime: () => now,
      signal: new AbortController().signal,
    },
    readNow,
    passMinutes: (minutes) => {
      now = new Date(now.getTime() + minutes * MILLISECONDS_PER_MINUTE)
    },
    askForToken,
    signIn: async (account) => {
      const token = await askForToken(account)
      const seal = (personId: string): string => sealToken(token, personId, testSettings.tokenKey)
      const signedIn = await people.signIn(account, { seal }, readNow())
      if (signedIn.outcome !== 'signed-in') throw new Error('Not signed in')
      return signedIn.person.personId
    },
    planNow: async (personId) => {
      const planned = await jobs.planJob(personId, { dueAt: readNow(), isAskedByPerson: true })
      if (planned.outcome === 'failed') throw new Error(planned.reason)
    },
    takeJob: async () => {
      const taken = await jobs.takeDueJob({ now: readNow(), lateSince: readNow() })
      if (taken.outcome !== 'taken') throw new Error('No job is due')
      return taken.job
    },
    readConnection,
    readLastFetch: async (personId) => {
      const { lastFetch } = await readConnection(personId)
      if (lastFetch === null) throw new Error('Nothing was fetched')
      return lastFetch
    },
    readThreadIds: async (personId) => {
      const read = await people.storeOf(personId).readThreads()
      if (read.outcome === 'failed') throw new Error(read.reason)
      return read.threads.map(({ thread }) => thread.id)
    },
    close: async () => {
      await google.close()
      await database.close()
    },
  }
}
