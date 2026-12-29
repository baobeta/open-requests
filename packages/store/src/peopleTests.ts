import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeEach, describe, expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import type { Draft } from '@open-requests/core/draft'
import type { MarkChange } from '@open-requests/core/markChange'
import type { FetchOfPerson, SignInAttempt } from '@open-requests/core/people'
import { MOST_STARTED_SIGN_INS } from '@open-requests/core/session'
import { hashThread } from './hashes.ts'
import type { Database, Queries } from './openDatabase.ts'
import type { NewToken, People, SavedToken } from './people.ts'
import { createJobs } from './postgresJobs.ts'
import { createPeople } from './postgresPeople.ts'
import { createStore } from './postgresStore.ts'
import {
  draft as draftTable,
  gmailConnection as connectionTable,
  job as jobTable,
  mark as markTable,
  person as personTable,
  session as sessionTable,
  signInAttempt as attemptTable,
  spending as spendingTable,
  spendingOfEverybody,
  thread as threadTable,
  threadCheck as checkTable,
} from './tables.ts'

const LONGEST_TEST_IN_MILLISECONDS = 60_000
const PEOPLE_AT_ONCE = 8
const ROUNDS_OF_A_RACE = 20
const EARLIER = '2026-11-12T09:00:00.000Z'
const LATER = '2026-11-12T09:05:00.000Z'
const MUCH_LATER = '2026-11-12T09:05:00.001Z'
const MUCH_LATER_THAN_ALL = '2026-11-12T09:06:00.000Z'
const ONE_HOUR_LATER = '2026-11-12T10:00:00.000Z'
const EIGHT_HOURS_LATER = '2026-11-12T17:00:00.000Z'
const SHORTLY_BEFORE_THAT = '2026-11-12T16:59:00.000Z'
const CALLERS_AT_ONCE = 100
const REFUSED_WITHOUT_ITS_PERSON = '23503'
const FINDER = 'claude-invented@1'

const { mia, anna } = inventedPeople
const question = { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' }
const { thread } = makeCase('a', 'direct', 'Visit', [question])
const draft: Draft = { requestId: 'a-1', nextStep: 'person', messages: [], sources: [], reason: 'It needs a decision' }
const change: MarkChange = { questionId: 'a-1', mark: { kind: 'answered' }, seenVersion: 0, changedAt: EARLIER }
const check = {
  threadId: thread.id,
  finder: FINDER,
  contentHash: hashThread(thread),
  result: { outcome: 'checked' as const, found: [] },
  checkedAt: EARLIER,
}
const lastFetch: FetchOfPerson = {
  fetchedAt: LATER,
  query: 'label:"Clients" newer_than:30d',
  label: 'Clients',
  threadIds: ['b', 'a'],
  hasMore: true,
  leftOutCount: 2,
  withoutTextCount: 1,
  leftOutIds: ['c', 'd'],
  withoutTextOf: { a: 1 },
}
const TODAY = '2026-11-12'
const cost = { day: TODAY, finder: FINDER, tokens: { input: 1_000, output: 200 }, cents: 0.25 }
const NEVER_CHECKED = { historyId: null, fullFetchAt: null }

const sealFor = (token: string): NewToken => ({ seal: (personId) => `${token} of ${personId}` })
const SAVED_TOKEN: SavedToken = { canOpen: () => true }

const makeAttempt = (settings: Partial<SignInAttempt> = {}): SignInAttempt => ({
  stateHash: randomUUID(),
  codeVerifier: 'some-verifier',
  nonce: 'some-nonce',
  askedForPermission: false,
  createdAt: EARLIER,
  ...settings,
})

export const testPeople = (
  name: string,
  openDatabases: () => { database: Database; databaseOfOther: Database },
): void => {
  describe(name, { timeout: LONGEST_TEST_IN_MILLISECONDS }, () => {
    const { database, databaseOfOther } = openDatabases()
    let people: People
    let peopleOfOther: People
    beforeEach(() => {
      people = createPeople(database)
      peopleOfOther = createPeople(databaseOfOther)
    })
    afterAll(() => Promise.all([...new Set([database, databaseOfOther])].map((opened) => opened.close())))

    const askDatabase = async <Answer>(ask: (queries: Queries) => Promise<Answer>): Promise<Answer> => {
      const opened = await database.open()
      if (opened.outcome === 'failed') throw new Error(opened.reason)
      try {
        return await ask(opened.queries)
      } finally {
        await opened.release()
      }
    }

    const signInAs = async (subject: string, address: string, now = EARLIER): Promise<string> => {
      const signedIn = await people.signIn({ subject, address }, sealFor('token'), now)
      if (signedIn.outcome !== 'signed-in') throw new Error('Not signed in')
      return signedIn.person.personId
    }

    const noteFetch = (personId: string, noted: unknown) =>
      askDatabase(async (queries) =>
        queries.update(connectionTable).set({ lastFetch: noted }).where(eq(connectionTable.personId, personId)),
      )

    const NOW_OF_REMOVAL = new Date('2027-01-02T09:00:00.000Z')
    const KEEP_60_DAYS = { keepEmailsDays: 60, now: NOW_OF_REMOVAL }
    const { thread: newThread } = makeCase('b', 'direct', 'Fence', [{ ...question, day: '2026-12-20' }])

    const readThreadIds = async (mailbox: Pick<ReturnType<People['storeOf']>, 'readThreads'>) => {
      const read = await mailbox.readThreads()
      return read.outcome === 'read' ? read.threads.map((stored) => stored.thread.id) : read
    }

    const signInSomebody = () => {
      const subject = randomUUID()
      return signInAs(subject, `${subject}@firm.example`)
    }

    const fillMailbox = async (personId: string): Promise<void> => {
      const store = people.storeOf(personId)
      expect(await store.saveThreads([thread], EARLIER)).toEqual({ outcome: 'saved' })
      expect(await store.saveCheck(check)).toEqual({ outcome: 'saved' })
      expect(await store.saveDraft(draft, EARLIER)).toEqual({ outcome: 'saved' })
      expect(await store.changeMark(change)).toMatchObject({ outcome: 'saved' })
      const planned = await createJobs(database).planJob(personId, { dueAt: EARLIER, isAskedByPerson: false })
      expect(planned).toEqual({ outcome: 'saved' })
      expect(await people.spendingOf(personId).add(cost)).toEqual({ outcome: 'saved' })
    }

    const countRowsOf = (personId: string): Promise<Record<string, number>> =>
      askDatabase(async (queries) => {
        const mailboxId = `person:${personId}`
        return {
          person: (await queries.select().from(personTable).where(eq(personTable.personId, personId))).length,
          connection: (await queries.select().from(connectionTable).where(eq(connectionTable.personId, personId)))
            .length,
          session: (await queries.select().from(sessionTable).where(eq(sessionTable.personId, personId))).length,
          job: (await queries.select().from(jobTable).where(eq(jobTable.personId, personId))).length,
          spending: (await queries.select().from(spendingTable).where(eq(spendingTable.personId, personId))).length,
          thread: (await queries.select().from(threadTable).where(eq(threadTable.mailboxId, mailboxId))).length,
          check: (await queries.select().from(checkTable).where(eq(checkTable.mailboxId, mailboxId))).length,
          draft: (await queries.select().from(draftTable).where(eq(draftTable.mailboxId, mailboxId))).length,
          mark: (await queries.select().from(markTable).where(eq(markTable.mailboxId, mailboxId))).length,
        }
      })

    test('the first sign-in creates a person with a sealed token', async () => {
      const subject = randomUUID()
      const signedIn = await people.signIn({ subject, address: 'mia@firm.example' }, sealFor('token'), EARLIER)
      expect(signedIn).toEqual({
        outcome: 'signed-in',
        person: { personId: expect.stringMatching(/^[0-9a-f-]{36}$/), address: 'mia@firm.example' },
      })
      if (signedIn.outcome !== 'signed-in') return
      const { personId } = signedIn.person
      expect(await people.readConnection(personId)).toEqual({
        outcome: 'read',
        connection: {
          sealedToken: `token of ${personId}`,
          grantedAt: EARLIER,
          needsSignIn: false,
          lastFetch: null,
          ...NEVER_CHECKED,
        },
      })
    })

    test('the same Google account with a new address stays the same person', async () => {
      const subject = randomUUID()
      const personId = await signInAs(subject, 'mia@firm.example')
      expect(await people.signIn({ subject, address: 'mia.berg@firm.example' }, SAVED_TOKEN, LATER)).toEqual({
        outcome: 'signed-in',
        person: { personId, address: 'mia.berg@firm.example' },
      })
      const rows = await askDatabase(async (queries) =>
        queries.select().from(personTable).where(eq(personTable.googleSubject, subject)),
      )
      expect(rows).toEqual([
        {
          personId,
          googleSubject: subject,
          address: 'mia.berg@firm.example',
          firstSignedInAt: new Date(EARLIER),
          lastSignedInAt: new Date(LATER),
        },
      ])
    })

    test('another Google account with the same address is another person', async () => {
      const first = await signInAs(randomUUID(), 'mia@firm.example')
      expect(await signInAs(randomUUID(), 'mia@firm.example')).not.toBe(first)
    })

    test('a sign-in from several windows at once creates one person', async () => {
      const identity = { subject: randomUUID(), address: 'mia@firm.example' }
      const outcomes = await Promise.all(
        Array.from({ length: PEOPLE_AT_ONCE }, (_, index) =>
          (index % 2 === 0 ? people : peopleOfOther).signIn(identity, sealFor(`token ${index}`), EARLIER),
        ),
      )
      const ids = outcomes.map((signedIn) => (signedIn.outcome === 'signed-in' ? signedIn.person.personId : signedIn))
      expect(new Set(ids).size).toBe(1)
    })

    const countPeople = async (subject: string): Promise<number> => {
      const rows = await askDatabase(async (queries) =>
        queries.select().from(personTable).where(eq(personTable.googleSubject, subject)),
      )
      return rows.length
    }

    test('nobody becomes a person without a token, so nothing stays when somebody gives up', async () => {
      const identity = { subject: randomUUID(), address: 'mia@firm.example' }
      expect(await people.signIn(identity, SAVED_TOKEN, EARLIER)).toEqual({ outcome: 'no-token' })
      expect(await countPeople(identity.subject)).toBe(0)
    })

    test('a token that Google refused counts as none, and the person stays as before', async () => {
      const subject = randomUUID()
      const personId = await signInAs(subject, 'mia@firm.example')
      expect(await people.changeToken(personId, `token of ${personId}`, { needsSignIn: true })).toEqual({
        outcome: 'saved',
      })
      expect(await people.signIn({ subject, address: 'new@firm.example' }, SAVED_TOKEN, LATER)).toEqual({
        outcome: 'no-token',
      })
      const [row] = await askDatabase(async (queries) =>
        queries.select().from(personTable).where(eq(personTable.personId, personId)),
      )
      expect(row).toMatchObject({ address: 'mia@firm.example', lastSignedInAt: new Date(EARLIER) })
    })

    test('a saved token that cannot be opened any more counts as none, and the person stays as before', async () => {
      const subject = randomUUID()
      const personId = await signInAs(subject, 'mia@firm.example')
      const asked: string[][] = []
      const canOpen: SavedToken['canOpen'] = (...parts) => {
        asked.push(parts)
        return false
      }
      expect(await people.signIn({ subject, address: 'new@firm.example' }, { canOpen }, LATER)).toEqual({
        outcome: 'no-token',
      })
      expect(asked).toEqual([[`token of ${personId}`, personId]])
      const [row] = await askDatabase(async (queries) =>
        queries.select().from(personTable).where(eq(personTable.personId, personId)),
      )
      expect(row).toMatchObject({ address: 'mia@firm.example', lastSignedInAt: new Date(EARLIER) })
    })

    test('a new token replaces the refused one, and the last fetch stays', async () => {
      const identity = { subject: randomUUID(), address: 'mia@firm.example' }
      const personId = await signInAs(identity.subject, identity.address)
      await noteFetch(personId, lastFetch)
      await people.changeToken(personId, `token of ${personId}`, { needsSignIn: true })
      expect(await people.signIn(identity, sealFor('new token'), LATER)).toMatchObject({ outcome: 'signed-in' })
      expect(await people.readConnection(personId)).toEqual({
        outcome: 'read',
        connection: {
          sealedToken: `new token of ${personId}`,
          grantedAt: LATER,
          needsSignIn: false,
          lastFetch,
          ...NEVER_CHECKED,
        },
      })
    })

    test('nothing of a sign-in is saved when its token cannot be sealed', async () => {
      const subject = randomUUID()
      const failsToSeal: NewToken = {
        seal: () => {
          throw new Error('some-refresh-token')
        },
      }
      const failed = await people.signIn({ subject, address: 'mia@firm.example' }, failsToSeal, EARLIER)
      expect(failed).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table person') })
      expect(JSON.stringify(failed)).not.toMatch(/refresh|mia@/)
      const rows = await askDatabase(async (queries) =>
        queries.select().from(personTable).where(eq(personTable.googleSubject, subject)),
      )
      expect(rows).toEqual([])
    })

    test('a changed token keeps everything else', async () => {
      const personId = await signInSomebody()
      await noteFetch(personId, lastFetch)
      expect(await people.changeToken(personId, `token of ${personId}`, { sealedToken: 'sealed again' })).toEqual({
        outcome: 'saved',
      })
      expect(await people.readConnection(personId)).toEqual({
        outcome: 'read',
        connection: {
          sealedToken: 'sealed again',
          grantedAt: EARLIER,
          needsSignIn: false,
          lastFetch,
          ...NEVER_CHECKED,
        },
      })
    })

    test.each([{ sealedToken: 'old token, sealed again' }, { needsSignIn: true }])(
      'a token that a new sign-in saved meanwhile is not changed by what was found out about the old one: %o',
      async (change) => {
        const identity = { subject: randomUUID(), address: 'mia@firm.example' }
        const personId = await signInAs(identity.subject, identity.address)
        await people.signIn(identity, sealFor('new token'), LATER)
        expect(await people.changeToken(personId, `token of ${personId}`, change)).toEqual({
          outcome: 'other-token-is-there',
        })
        expect(await people.readConnection(personId)).toMatchObject({
          connection: { sealedToken: `new token of ${personId}`, needsSignIn: false },
        })
      },
    )

    test('a sign-in at the same moment always keeps its new token', async () => {
      const identity = { subject: randomUUID(), address: 'mia@firm.example' }
      const personId = await signInAs(identity.subject, identity.address)
      await Promise.all([
        ...Array.from({ length: PEOPLE_AT_ONCE }, () =>
          peopleOfOther.changeToken(personId, `token of ${personId}`, { sealedToken: 'sealed again' }),
        ),
        people.signIn(identity, sealFor('new token'), LATER),
      ])
      expect(await people.readConnection(personId)).toMatchObject({
        connection: { sealedToken: `new token of ${personId}` },
      })
    })

    test('a mailbox is read with its connection and only its own emails, and is missing for somebody unknown', async () => {
      const [personId, otherId] = [await signInSomebody(), await signInSomebody()]
      await fillMailbox(personId)
      await noteFetch(personId, lastFetch)
      expect(await people.readMailbox(personId)).toMatchObject({
        outcome: 'read',
        connection: { sealedToken: `token of ${personId}`, lastFetch },
        threads: [{ thread, fetchedAt: EARLIER }],
      })
      expect(await people.readMailbox(otherId)).toMatchObject({ connection: { lastFetch: null }, threads: [] })
      expect(await people.readMailbox(randomUUID())).toEqual({ outcome: 'missing' })
    })

    test('a last fetch that cannot be read counts as missing', async () => {
      const personId = await signInSomebody()
      await noteFetch(personId, { threadIds: 7 })
      expect(await people.readConnection(personId)).toMatchObject({ outcome: 'read', connection: { lastFetch: null } })
    })

    test('the connection of a person who is gone cannot be saved', async () => {
      const personId = await signInSomebody()
      await people.deletePerson(personId)
      expect(await people.changeToken(personId, `token of ${personId}`, { needsSignIn: true })).toEqual({
        outcome: 'other-token-is-there',
      })
      expect(await people.readConnection(personId)).toEqual({ outcome: 'missing' })
    })

    test('somebody whose permission ended at Google must sign in again, and nobody else', async () => {
      const [subject, otherSubject] = [randomUUID(), randomUUID()]
      const personId = await signInAs(subject, 'mia@firm.example')
      const otherId = await signInAs(otherSubject, 'tom@firm.example')
      expect(await people.requireSignIn(subject)).toEqual({ outcome: 'saved' })
      expect(await people.readConnection(personId)).toMatchObject({ connection: { needsSignIn: true } })
      expect(await people.readConnection(otherId)).toMatchObject({ connection: { needsSignIn: false } })
      expect(await people.requireSignIn(randomUUID())).toEqual({ outcome: 'missing' })
    })

    test('a started sign-in can be taken once', async () => {
      const attempt = makeAttempt({ askedForPermission: true })
      expect(await people.saveAttempt(attempt)).toEqual({ outcome: 'saved' })
      expect(await people.takeAttempt(randomUUID())).toEqual({ outcome: 'missing' })
      expect(await people.takeAttempt(attempt.stateHash)).toEqual({ outcome: 'taken', attempt })
      expect(await people.takeAttempt(attempt.stateHash)).toEqual({ outcome: 'missing' })
    })

    test('of many answers for the same sign-in at the same time only one gets it', async () => {
      const attempt = makeAttempt()
      await people.saveAttempt(attempt)
      const taken = await Promise.all(
        Array.from({ length: PEOPLE_AT_ONCE }, (_, index) =>
          (index % 2 === 0 ? people : peopleOfOther).takeAttempt(attempt.stateHash),
        ),
      )
      expect(taken.filter(({ outcome }) => outcome === 'taken')).toHaveLength(1)
      expect(taken.filter(({ outcome }) => outcome === 'missing')).toHaveLength(PEOPLE_AT_ONCE - 1)
    })

    test('a new sign-in removes those that nobody finished within 5 minutes, and no others', async () => {
      const old = makeAttempt()
      const recent = makeAttempt({ createdAt: LATER })
      await people.saveAttempt(old)
      await people.saveAttempt(recent)
      const readHashes = () =>
        askDatabase(async (queries) => (await queries.select().from(attemptTable)).map(({ stateHash }) => stateHash))
      expect(await readHashes()).toEqual(expect.arrayContaining([old.stateHash, recent.stateHash]))
      const newest = makeAttempt({ createdAt: MUCH_LATER })
      await people.saveAttempt(newest)
      const hashes = await readHashes()
      expect(hashes).toEqual(expect.arrayContaining([recent.stateHash, newest.stateHash]))
      expect(hashes).not.toContain(old.stateHash)
    })

    test('many started sign-ins do not fill the database: the oldest make room for the new one', async () => {
      const startedLongAgo = Array.from({ length: MOST_STARTED_SIGN_INS }, (_, index) => ({
        ...makeAttempt(),
        createdAt: new Date(Date.parse(LATER) + index),
      }))
      await askDatabase(async (queries) => {
        await queries.delete(attemptTable)
        await queries.insert(attemptTable).values(startedLongAgo)
      })
      const newest = makeAttempt({ createdAt: MUCH_LATER_THAN_ALL })
      expect(await people.saveAttempt(newest)).toEqual({ outcome: 'saved' })
      const left = await askDatabase(async (queries) => queries.select().from(attemptTable))
      const hashes = new Set(left.map(({ stateHash }) => stateHash))
      expect(hashes.size).toBe(MOST_STARTED_SIGN_INS)
      expect(hashes.has(newest.stateHash)).toBe(true)
      expect(startedLongAgo.filter(({ stateHash }) => !hashes.has(stateHash))).toEqual([startedLongAgo[0]])
    })

    test('a session is read back with its person, and not after it ended', async () => {
      const subject = randomUUID()
      const personId = await signInAs(subject, 'mia@firm.example')
      const tokenHash = randomUUID()
      expect(await people.readSession(tokenHash)).toEqual({ outcome: 'missing' })
      expect(await people.startSession(personId, tokenHash, EARLIER)).toEqual({ outcome: 'saved' })
      const person = { personId, address: 'mia@firm.example' }
      expect(await people.readSession(tokenHash)).toEqual({
        outcome: 'read',
        session: { createdAt: EARLIER, lastUsedAt: EARLIER },
        person,
      })
      expect(await people.touchSession(tokenHash, LATER)).toEqual({ outcome: 'saved' })
      expect(await people.readSession(tokenHash)).toEqual({
        outcome: 'read',
        session: { createdAt: EARLIER, lastUsedAt: LATER },
        person,
      })
      expect(await people.endSession(tokenHash)).toEqual({ outcome: 'saved' })
      expect(await people.readSession(tokenHash)).toEqual({ outcome: 'missing' })
    })

    test('using or ending one session does not touch another one, and does not bring back an ended one', async () => {
      const personId = await signInSomebody()
      const [first, second] = [randomUUID(), randomUUID()]
      await people.startSession(personId, first, EARLIER)
      await people.startSession(personId, second, EARLIER)
      await people.endSession(first)
      await people.touchSession(first, LATER)
      expect(await people.readSession(first)).toEqual({ outcome: 'missing' })
      expect(await people.readSession(second)).toMatchObject({ session: { lastUsedAt: EARLIER } })
    })

    const readSessionHashes = () =>
      askDatabase(async (queries) => (await queries.select().from(sessionTable)).map(({ tokenHash }) => tokenHash))

    test.each([
      ['a new sign-in starts', (now: string) => people.saveAttempt(makeAttempt({ createdAt: now }))],
      ['somebody is signed in', async (now: string) => people.startSession(await signInSomebody(), randomUUID(), now)],
    ])('when %s, ended sessions and old attempts are removed, and no others', async (_name, act) => {
      const personId = await signInSomebody()
      const [unused, old, valid] = [randomUUID(), randomUUID(), randomUUID()]
      await people.startSession(personId, old, EARLIER)
      await people.touchSession(old, SHORTLY_BEFORE_THAT)
      await people.startSession(personId, unused, EARLIER)
      const attempt = makeAttempt()
      await people.saveAttempt(attempt)
      await act(ONE_HOUR_LATER)
      expect(await readSessionHashes()).not.toContain(unused)
      expect(await readSessionHashes()).toContain(old)
      expect(await people.takeAttempt(attempt.stateHash)).toEqual({ outcome: 'missing' })
      await people.startSession(personId, valid, SHORTLY_BEFORE_THAT)
      await act(EIGHT_HOURS_LATER)
      expect(await readSessionHashes()).not.toContain(old)
      expect(await readSessionHashes()).toContain(valid)
    })

    test('a person is read with the time of the last sign-in, because a session never lasts longer than a day', async () => {
      const subject = randomUUID()
      const personId = await signInAs(subject, 'mia@firm.example')
      await people.signIn({ subject, address: 'mia.berg@firm.example' }, SAVED_TOKEN, LATER)
      expect(await people.readPerson(personId)).toEqual({
        outcome: 'read',
        person: { personId, address: 'mia.berg@firm.example', lastSignedInAt: LATER },
      })
      await people.deletePerson(personId)
      expect(await people.readPerson(personId)).toEqual({ outcome: 'missing' })
    })

    test('nobody gets a session without being a person', async () => {
      expect(await people.startSession(randomUUID(), randomUUID(), EARLIER)).toEqual({
        outcome: 'failed',
        reason: expect.stringContaining(REFUSED_WITHOUT_ITS_PERSON),
      })
    })

    test('one person never sees the threads, results, drafts or marks of another one', async () => {
      const [first, second] = [await signInSomebody(), await signInSomebody()]
      await fillMailbox(first)
      const store = people.storeOf(second)
      expect(await store.readThreads()).toEqual({ outcome: 'read', threads: [] })
      expect(await store.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [] })
      expect(await store.readDrafts()).toEqual({ outcome: 'read', drafts: [] })
      expect(await store.readMarks()).toEqual({ outcome: 'read', marks: {} })
      expect(await people.storeOf(first).readThreads()).toMatchObject({ threads: [{ thread }] })
    })

    test('a person who is deleted leaves nothing behind, and everybody else keeps everything', async () => {
      const [gone, staying] = [await signInSomebody(), await signInSomebody()]
      const invented = createStore(database, `invented ${randomUUID()}`)
      await invented.saveDraft(draft, EARLIER)
      const tokenHashOfGone = randomUUID()
      for (const [personId, tokenHash] of [
        [gone, tokenHashOfGone],
        [staying, randomUUID()],
      ] as const) {
        await fillMailbox(personId)
        await people.startSession(personId, tokenHash, EARLIER)
      }
      const everything = {
        person: 1,
        connection: 1,
        session: 1,
        job: 1,
        spending: 1,
        thread: 1,
        check: 1,
        draft: 1,
        mark: 1,
      }
      expect(await countRowsOf(gone)).toEqual(everything)
      expect(await people.deletePerson(gone)).toEqual({ outcome: 'saved' })
      expect(await people.removeTraces()).toEqual({ outcome: 'saved' })
      expect(await countRowsOf(gone)).toEqual({
        person: 0,
        connection: 0,
        session: 0,
        job: 0,
        spending: 0,
        thread: 0,
        check: 0,
        draft: 0,
        mark: 0,
      })
      expect(await countRowsOf(staying)).toEqual(everything)
      expect(await invented.readDrafts()).toEqual({ outcome: 'read', drafts: [draft] })
      expect(await people.readSession(tokenHashOfGone)).toEqual({ outcome: 'missing' })
    })

    test('nothing can be saved for a person who is gone, also by a program that still has their mailbox', async () => {
      const personId = await signInSomebody()
      const store = peopleOfOther.storeOf(personId)
      expect(await store.saveThreads([thread], EARLIER)).toEqual({ outcome: 'saved' })
      await people.deletePerson(personId)
      const gone = { outcome: 'failed', reason: expect.stringContaining('not connected') }
      expect(await store.saveThreads([thread], LATER)).toEqual(gone)
      expect(await store.saveCheck(check)).toEqual(gone)
      expect(await store.saveDraft(draft, LATER)).toEqual(gone)
      expect(await store.addMissingDrafts([draft], LATER)).toEqual(gone)
      expect(await store.changeMark(change)).toEqual(gone)
      expect(await peopleOfOther.spendingOf(personId).add(cost)).toEqual({ outcome: 'person-is-gone' })
      expect(Object.values(await countRowsOf(personId))).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0])
    })

    test('emails that are saved while the person is deleted do not stay', async () => {
      for (let round = 0; round < ROUNDS_OF_A_RACE; round += 1) {
        const personId = await signInSomebody()
        const store = peopleOfOther.storeOf(personId)
        await Promise.all([
          store.saveThreads([thread], EARLIER),
          store.changeMark(change),
          people.deletePerson(personId),
          store.saveThreads([thread], LATER),
        ])
        expect(await countRowsOf(personId)).toMatchObject({ person: 0, thread: 0, mark: 0 })
      }
    })

    test('a person is deleted completely or not at all', async () => {
      const personId = await signInSomebody()
      await fillMailbox(personId)
      const before = await countRowsOf(personId)
      await askDatabase(async (queries) => {
        await queries.execute(
          sql`create function refuse_to_delete() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`,
        )
        await queries.execute(
          sql`create trigger refuses_to_delete before delete on mark for each row execute function refuse_to_delete()`,
        )
      })
      const refused = await people.deletePerson(personId)
      await askDatabase(async (queries) => queries.execute(sql`drop function refuse_to_delete cascade`))
      expect(refused).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table person') })
      expect(await countRowsOf(personId)).toEqual(before)
      expect(await people.deletePerson(personId)).toEqual({ outcome: 'saved' })
    })

    test('a Google account that comes back after it was deleted starts empty, as a new person', async () => {
      const subject = randomUUID()
      const before = await signInAs(subject, 'mia@firm.example')
      await fillMailbox(before)
      await people.deletePerson(before)
      const after = await signInAs(subject, 'mia@firm.example', LATER)
      expect(after).not.toBe(before)
      expect(await people.storeOf(after).readThreads()).toEqual({ outcome: 'read', threads: [] })
    })

    test('what a paid finder costs is added up for each person, each day and all finders', async () => {
      const [personId, otherId] = [await signInSomebody(), await signInSomebody()]
      const spending = people.spendingOf(personId)
      expect(await spending.readCents(TODAY)).toMatchObject({ outcome: 'read', cents: 0 })
      await spending.add(cost)
      await spending.add({ ...cost, finder: 'another-finder', cents: 1 })
      await spending.add({ ...cost, day: '2026-11-13', cents: 8 })
      expect(await spending.readCents(TODAY)).toMatchObject({ outcome: 'read', cents: 1.25 })
      expect(await spending.readCents('2026-11-13')).toMatchObject({ outcome: 'read', cents: 8 })
      expect(await people.spendingOf(otherId).readCents(TODAY)).toMatchObject({ outcome: 'read', cents: 0 })
    })

    test('what everybody spent on a day stays when a person is deleted, and holds nothing about them', async () => {
      const day = '2026-11-20'
      const costOfDay = { ...cost, day }
      const [first, second] = [await signInSomebody(), await signInSomebody()]
      await people.spendingOf(first).add(costOfDay)
      await people.spendingOf(second).add({ ...costOfDay, cents: 1 })
      expect(await people.spendingOf(second).readCents(day)).toEqual({
        outcome: 'read',
        cents: 1,
        centsOfEverybody: 1.25,
      })
      await people.deletePerson(first)
      await people.spendingOf(first).add(costOfDay)
      const another = await signInSomebody()
      expect(await people.spendingOf(another).readCents(day)).toEqual({
        outcome: 'read',
        cents: 0,
        centsOfEverybody: 1.5,
      })
      const rows = await askDatabase(async (queries) =>
        queries.select().from(spendingOfEverybody).where(eq(spendingOfEverybody.day, day)),
      )
      expect(rows).toEqual([{ day, cents: 1.5 }])
    })

    test('of costs that are saved at the same moment, none is lost', async () => {
      const personId = await signInSomebody()
      await Promise.all(
        Array.from({ length: PEOPLE_AT_ONCE }, (_, index) =>
          (index % 2 === 0 ? people : peopleOfOther).spendingOf(personId).add(cost),
        ),
      )
      const rows = await askDatabase(async (queries) =>
        queries.select().from(spendingTable).where(eq(spendingTable.personId, personId)),
      )
      expect(rows).toEqual([
        { personId, day: TODAY, finder: FINDER, inputTokens: 8_000, outputTokens: 1_600, cents: 2 },
      ])
    })

    describe('money for a paid finder is reserved before it is spent', () => {
      const limits = { centsPerPersonAndDay: 10, centsPerDay: 15 }
      const RESERVED = { outcome: 'reserved' }
      const LIMIT_REACHED = { outcome: 'limit-reached' }

      test('until the next price does not fit into the limit of the person any more, for all finders together', async () => {
        const day = '2026-12-01'
        const spending = people.spendingOf(await signInSomebody())
        expect(await spending.reserve({ day, finder: FINDER, cents: 4 }, limits)).toEqual(RESERVED)
        expect(await spending.reserve({ day, finder: 'another-finder', cents: 4 }, limits)).toEqual(RESERVED)
        expect(await spending.reserve({ day, finder: FINDER, cents: 2.01 }, limits)).toEqual(LIMIT_REACHED)
        expect(await spending.readCents(day)).toEqual({ outcome: 'read', cents: 8, centsOfEverybody: 8 })
        expect(await spending.reserve({ day, finder: FINDER, cents: 2 }, limits)).toEqual(RESERVED)
        expect(await spending.reserve({ day: '2026-12-02', finder: FINDER, cents: 4 }, limits)).toEqual(RESERVED)
      })

      test('until the next price does not fit into the limit for everybody together', async () => {
        const day = '2026-12-03'
        const [first, second] = [await signInSomebody(), await signInSomebody()]
        expect(await people.spendingOf(first).reserve({ day, finder: FINDER, cents: 10 }, limits)).toEqual(RESERVED)
        const spending = peopleOfOther.spendingOf(second)
        expect(await spending.reserve({ day, finder: FINDER, cents: 5.01 }, limits)).toEqual(LIMIT_REACHED)
        expect(await spending.readCents(day)).toEqual({ outcome: 'read', cents: 0, centsOfEverybody: 10 })
        expect(await spending.reserve({ day, finder: FINDER, cents: 5 }, limits)).toEqual(RESERVED)
      })

      test('and the reserved price is replaced by the real one', async () => {
        const day = '2026-12-04'
        const spending = people.spendingOf(await signInSomebody())
        await spending.reserve({ day, finder: FINDER, cents: 9 }, limits)
        await spending.add({ day, finder: FINDER, tokens: { input: 1_000, output: 200 }, cents: 1 - 9 })
        expect(await spending.readCents(day)).toEqual({ outcome: 'read', cents: 1, centsOfEverybody: 1 })
        expect(await spending.reserve({ day, finder: FINDER, cents: 9 }, limits)).toEqual(RESERVED)
      })

      test('never for a price that is not known', async () => {
        const day = '2026-12-05'
        const spending = people.spendingOf(await signInSomebody())
        expect(await spending.reserve({ day, finder: FINDER, cents: Number.NaN }, limits)).toEqual(LIMIT_REACHED)
      })

      test('never for a person who is gone', async () => {
        const day = '2026-12-06'
        const [gone, staying] = [await signInSomebody(), await signInSomebody()]
        await people.deletePerson(gone)
        expect(await peopleOfOther.spendingOf(gone).reserve({ day, finder: FINDER, cents: 1 }, limits)).toEqual({
          outcome: 'failed',
          reason: expect.stringContaining('not connected'),
        })
        expect(await people.spendingOf(staying).readCents(day)).toMatchObject({ centsOfEverybody: 0 })
      })

      test('by many callers at once, and the sum never passes a limit, also while prices are corrected', async () => {
        const day = '2026-12-07'
        const [highestPrice, realPrice] = [0.7, 0.3]
        const personIds = [await signInSomebody(), await signInSomebody(), await signInSomebody()]
        const seen: { cents: number; centsOfEverybody: number }[] = []
        const outcomes = await Promise.all(
          Array.from({ length: CALLERS_AT_ONCE }, async (_, index) => {
            const spending = (index % 2 === 0 ? people : peopleOfOther).spendingOf(personIds[index % 3] ?? '')
            const reserved = await spending.reserve({ day, finder: FINDER, cents: highestPrice }, limits)
            const read = await spending.readCents(day)
            if (read.outcome === 'read') seen.push(read)
            if (reserved.outcome === 'reserved' && index % 4 === 0)
              await spending.add({ day, finder: FINDER, tokens: cost.tokens, cents: realPrice - highestPrice })
            return { reserved: reserved.outcome, isCorrected: index % 4 === 0 }
          }),
        )
        const paid = outcomes.filter(({ reserved }) => reserved === 'reserved')
        const expected = paid.reduce((sum, { isCorrected }) => sum + (isCorrected ? realPrice : highestPrice), 0)
        expect(seen).toHaveLength(CALLERS_AT_ONCE)
        expect(Math.max(...seen.map(({ cents }) => cents))).toBeLessThanOrEqual(limits.centsPerPersonAndDay)
        expect(Math.max(...seen.map(({ centsOfEverybody }) => centsOfEverybody))).toBeLessThanOrEqual(
          limits.centsPerDay,
        )
        expect(outcomes.map(({ reserved }) => reserved)).toContain('limit-reached')
        expect(paid.length).toBeGreaterThanOrEqual(Math.floor(limits.centsPerDay / highestPrice))
        const end = await people.spendingOf(personIds[0] ?? '').readCents(day)
        expect(end.outcome === 'read' && end.centsOfEverybody).toBeCloseTo(expected)
      })
    })

    test('a value that the database cannot keep is a failure that does not repeat it', async () => {
      const refused = await people.signIn(
        { subject: `${randomUUID()}\u0000`, address: 'mia@firm.example' },
        sealFor('token'),
        EARLIER,
      )
      expect(refused).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table person') })
      expect(JSON.stringify(refused)).not.toMatch(/mia|token/)
    })

    describe('old emails', () => {
      beforeEach(async () => {
        await askDatabase(async (queries) => queries.delete(threadTable))
      })

      test('leave every mailbox with their results, and the marks and the new emails stay', async () => {
        const owners = [await signInSomebody(), await signInSomebody()]
        for (const personId of owners) {
          await fillMailbox(personId)
          await people.storeOf(personId).saveThreads([thread, newThread], EARLIER)
          await noteFetch(personId, lastFetch)
        }
        expect(await people.removeOldThreads(KEEP_60_DAYS)).toEqual({ outcome: 'removed', count: 2 })
        for (const personId of owners) {
          expect(await readThreadIds(people.storeOf(personId))).toEqual(['b'])
          expect(await countRowsOf(personId)).toMatchObject({ connection: 1, job: 1, thread: 1, check: 0, mark: 1 })
          expect(await people.readConnection(personId)).toMatchObject({
            connection: { lastFetch: { ...lastFetch, threadIds: ['b'] } },
          })
        }
        expect(await people.removeOldThreads(KEEP_60_DAYS)).toEqual({ outcome: 'removed', count: 0 })
      })

      test('stay when they are young enough, and nothing is written', async () => {
        const personId = await signInSomebody()
        await fillMailbox(personId)
        await noteFetch(personId, lastFetch)
        expect(await people.removeOldThreads({ keepEmailsDays: 61, now: NOW_OF_REMOVAL })).toEqual({
          outcome: 'removed',
          count: 0,
        })
        expect(await countRowsOf(personId)).toMatchObject({ thread: 1, check: 1 })
        expect(await people.readConnection(personId)).toMatchObject({ connection: { lastFetch } })
      })

      test('of the invented mailbox always stay', async () => {
        const invented = createStore(database, 'invented')
        await invented.saveThreads([thread], EARLIER)
        await people.removeOldThreads(KEEP_60_DAYS)
        expect(await readThreadIds(invented)).toEqual(['a'])
      })

      test('that nobody owns any more leave too, and a mailbox without a finished fetch is no problem', async () => {
        const personId = await signInSomebody()
        await fillMailbox(personId)
        const mailboxId = `person:${randomUUID()}`
        await createStore(database, mailboxId).saveThreads([thread], EARLIER)
        expect(await people.removeOldThreads(KEEP_60_DAYS)).toEqual({ outcome: 'removed', count: 2 })
        expect(await readThreadIds(createStore(database, mailboxId))).toEqual([])
      })

      test('are removed once when two programs do it at the same moment', async () => {
        for (let round = 0; round < ROUNDS_OF_A_RACE; round += 1) {
          const personId = await signInSomebody()
          await fillMailbox(personId)
          const removed = await Promise.all([people, peopleOfOther].map((one) => one.removeOldThreads(KEEP_60_DAYS)))
          const counts = removed.map((one) => (one.outcome === 'removed' ? one.count : Number.NaN))
          expect(counts.toSorted((first, second) => first - second)).toEqual([0, 1])
        }
      })
    })
  })
}
