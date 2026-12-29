import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeEach, describe, expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import type { JobState } from '@open-requests/core/mailboxCheck'
import type { FetchOfPerson } from '@open-requests/core/people'
import type { CheckedMail, Jobs, TakenJob } from './jobs.ts'
import type { Database, Queries } from './openDatabase.ts'
import type { People } from './people.ts'
import { createJobs } from './postgresJobs.ts'
import { createPeople } from './postgresPeople.ts'
import { job as jobTable, person as personTable, thread as threadTable, workerSign } from './tables.ts'

const LONGEST_TEST_IN_MILLISECONDS = 60_000
const TAKERS_AT_ONCE = 8
const ROUNDS_OF_A_RACE = 20
const at = (time: string) => `2026-11-12T${time}.000Z`
const NOW = at('09:00:00')
const LOCK_END = at('09:10:00')
const SHORTLY_BEFORE_LOCK_END = at('09:09:59')
const NOTHING_IS_LATE = at('00:00:00')
const NEXT_CHECK = at('09:15:00')
const LOST = { outcome: 'job-lost' }
const SAVED = { outcome: 'saved' }

const { mia, anna } = inventedPeople
const makeThread = (id: string, body = `When is the visit of ${id}?`) =>
  makeCase(id, 'direct', 'Visit', [{ day: '2026-11-02', from: anna, to: [mia], body }]).thread

const makeMail = (threadIds: string[], change: Partial<CheckedMail> = {}): CheckedMail => {
  const lastFetch: FetchOfPerson = {
    fetchedAt: NOW,
    query: 'label:"Clients" newer_than:30d',
    label: 'Clients',
    threadIds,
    hasMore: false,
    leftOutCount: 1,
    withoutTextCount: 2,
    leftOutIds: ['odd'],
    withoutTextOf: { [threadIds[0] ?? 'none']: 2 },
  }
  return {
    threads: threadIds.map((id) => makeThread(id)),
    lastFetch,
    lastEmailAtOf: {},
    historyId: '1005',
    isFullFetch: true,
    ...change,
  }
}

export const testJobs = (
  name: string,
  openDatabases: () => { database: Database; databaseOfOther: Database },
): void => {
  describe(name, { timeout: LONGEST_TEST_IN_MILLISECONDS }, () => {
    const { database, databaseOfOther } = openDatabases()
    const people: People = createPeople(database)
    const jobs: Jobs = createJobs(database)
    const jobsOfOther: Jobs = createJobs(databaseOfOther)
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

    beforeEach(() =>
      askDatabase(async (queries) => {
        await queries.delete(personTable)
      }),
    )

    const signInSomebody = async (now = NOW): Promise<string> => {
      const subject = randomUUID()
      const identity = { subject, address: `${subject}@firm.example` }
      const signedIn = await people.signIn(identity, { seal: () => 'sealed' }, now)
      if (signedIn.outcome !== 'signed-in') throw new Error('Not signed in')
      return signedIn.person.personId
    }

    const planFor = async (dueAt = NOW, isAskedByPerson = false): Promise<string> => {
      const personId = await signInSomebody()
      expect(await jobs.planJob(personId, { dueAt, isAskedByPerson })).toEqual(SAVED)
      return personId
    }

    const take = async (now = NOW, from = jobs, lateSince = NOTHING_IS_LATE): Promise<TakenJob> => {
      const taken = await from.takeDueJob({ now, lateSince })
      if (taken.outcome !== 'taken') throw new Error('No job was due')
      return taken.job
    }

    const readJobs = (personId: string) =>
      askDatabase(async (queries) => queries.select().from(jobTable).where(eq(jobTable.personId, personId)))

    const readState = async (personId: string): Promise<JobState> => {
      const read = await jobs.readJob(personId)
      if (read.outcome !== 'read') throw new Error('No job')
      return read.job
    }

    const readConnection = async (personId: string) => {
      const read = await people.readConnection(personId)
      if (read.outcome !== 'read') throw new Error('No connection')
      return read.connection
    }

    const readThreadIds = async (personId: string) => {
      const read = await people.storeOf(personId).readThreads()
      return read.outcome === 'read' ? read.threads.map(({ thread }) => thread.id) : read
    }

    test('nobody gets a job before it is due, and the taker learns when the next one is', async () => {
      expect(await jobs.takeDueJob({ now: NOW, lateSince: NOTHING_IS_LATE })).toEqual({
        outcome: 'nothing-due',
        nextDueAt: null,
      })
      const personId = await planFor(NEXT_CHECK)
      await planFor(at('10:00:00'))
      expect(await jobs.takeDueJob({ now: NOW, lateSince: NOTHING_IS_LATE })).toEqual({
        outcome: 'nothing-due',
        nextDueAt: NEXT_CHECK,
      })
      expect(await jobs.takeDueJob({ now: NEXT_CHECK, lateSince: NOTHING_IS_LATE })).toEqual({
        outcome: 'taken',
        job: {
          jobId: expect.stringMatching(/^[0-9a-f-]{36}$/),
          personId,
          tries: 0,
          lockedUntil: at('09:25:00'),
          wasAskedByPerson: false,
        },
      })
    })

    test('anybody can ask when the next job is due, and nobody loses a job by that', async () => {
      expect(await jobs.readNextDue()).toEqual({ outcome: 'read', nextDueAt: null })
      await planFor(NEXT_CHECK)
      await planFor(NOW)
      expect(await jobs.readNextDue()).toEqual({ outcome: 'read', nextDueAt: NOW })
      const { lockedUntil } = await take()
      expect(await jobs.readNextDue()).toEqual({
        outcome: 'read',
        nextDueAt: lockedUntil,
      })
    })

    test('the newest answer about the worker counts, also after its clock was set back', async () => {
      await askDatabase((queries) => queries.delete(workerSign))
      expect(await jobs.readSignOfLife()).toEqual({ outcome: 'read', aliveAt: null })
      expect(await jobs.saveSignOfLife(NOW)).toEqual(SAVED)
      expect(await jobsOfOther.saveSignOfLife(NEXT_CHECK)).toEqual(SAVED)
      expect(await jobs.readSignOfLife()).toEqual({ outcome: 'read', aliveAt: NEXT_CHECK })
      expect(await jobs.saveSignOfLife(NOW)).toEqual(SAVED)
      expect(await jobs.readSignOfLife()).toEqual({ outcome: 'read', aliveAt: NOW })
    })

    test('the job of a person who waits in front of the page comes first, and then the oldest', async () => {
      const older = await planFor(at('08:00:00'))
      const oldest = await planFor(at('07:00:00'))
      const waiting = await planFor(NOW, true)
      const order = [await take(), await take(), await take()]
      expect(order.map(({ personId }) => personId)).toEqual([waiting, oldest, older])
    })

    test('a planned job that is late counts like one that somebody waits for, so nobody is left behind', async () => {
      const waiting = await planFor(at('08:50:00'), true)
      const late = await planFor(at('08:45:00'))
      const almostLate = await planFor(at('08:45:01'))
      const order = [await take(NOW, jobs, at('08:45:00')), await take(NOW, jobs, at('08:45:00')), await take()]
      expect(order.map(({ personId }) => personId)).toEqual([late, waiting, almostLate])
    })

    test('of many takers each due job goes to exactly one', async () => {
      for (let round = 0; round < ROUNDS_OF_A_RACE; round += 1) {
        const owners = [await planFor(), await planFor()]
        const taken = await Promise.all(
          Array.from({ length: TAKERS_AT_ONCE }, (_, index) =>
            (index % 2 === 0 ? jobs : jobsOfOther).takeDueJob({ now: NOW, lateSince: NOTHING_IS_LATE }),
          ),
        )
        const winners = taken.flatMap((one) => (one.outcome === 'taken' ? [one.job.personId] : []))
        expect(winners.toSorted()).toEqual(owners.toSorted())
        expect(taken.filter(({ outcome }) => outcome === 'nothing-due')).toHaveLength(TAKERS_AT_ONCE - 2)
      }
    })

    test('a person has one job, and the earlier time counts', async () => {
      const personId = await planFor(NEXT_CHECK)
      await jobs.planJob(personId, { dueAt: at('10:00:00'), isAskedByPerson: false })
      expect(await readJobs(personId)).toMatchObject([{ dueAt: new Date(NEXT_CHECK), isAskedByPerson: false }])
      await jobs.planJob(personId, { dueAt: NOW, isAskedByPerson: true })
      await jobs.planJob(personId, { dueAt: NEXT_CHECK, isAskedByPerson: false })
      expect(await readJobs(personId)).toMatchObject([
        { kind: 'check-mailbox', dueAt: new Date(NOW), isAskedByPerson: true },
      ])
    })

    test('two people who plan at the same moment for one mailbox get one job', async () => {
      const personId = await signInSomebody()
      const plan = { dueAt: NOW, isAskedByPerson: true }
      const planned = await Promise.all(
        [jobs, jobsOfOther, jobs, jobsOfOther].map((one) => one.planJob(personId, plan)),
      )
      expect(planned).toEqual([SAVED, SAVED, SAVED, SAVED])
      expect(await readJobs(personId)).toHaveLength(1)
    })

    test('nobody can plan a job for somebody who is gone', async () => {
      const personId = await signInSomebody()
      await people.deletePerson(personId)
      expect(await jobs.planJob(personId, { dueAt: NOW, isAskedByPerson: true })).toEqual({
        outcome: 'failed',
        reason: expect.stringContaining('not connected'),
      })
    })

    test('the job of a worker that died goes to another one after 10 minutes, and not before', async () => {
      const personId = await planFor()
      const first = await take()
      expect(first.lockedUntil).toBe(LOCK_END)
      expect(await jobsOfOther.takeDueJob({ now: SHORTLY_BEFORE_LOCK_END, lateSince: NOTHING_IS_LATE })).toEqual({
        outcome: 'nothing-due',
        nextDueAt: LOCK_END,
      })
      expect(await take(LOCK_END, jobsOfOther)).toEqual({ ...first, personId, lockedUntil: at('09:20:00') })
    })

    test('a finished job comes back at its next time, without the problem from before', async () => {
      const personId = await planFor(NOW, true)
      await jobs.failJob(await take(), { problem: 'unreachable', tries: 3, nextDueAt: NOW })
      const again = await take()
      expect(again.tries).toBe(3)
      expect(await jobs.finishJob(again, { nextDueAt: NEXT_CHECK, mail: null })).toEqual(SAVED)
      expect(await readJobs(personId)).toMatchObject([
        { dueAt: new Date(NEXT_CHECK), lockedUntil: null, tries: 0, lastProblem: null, isAskedByPerson: false },
      ])
      expect((await take(NEXT_CHECK)).jobId).toBe(again.jobId)
    })

    test('a job without a next time stays quiet until somebody plans it again', async () => {
      const personId = await planFor()
      await jobs.failJob(await take(), { problem: 'firm', tries: 1, nextDueAt: null })
      expect(await jobs.takeDueJob({ now: at('23:00:00'), lateSince: NOTHING_IS_LATE })).toEqual({
        outcome: 'nothing-due',
        nextDueAt: null,
      })
      expect(await readJobs(personId)).toMatchObject([{ dueAt: null, lockedUntil: null, lastProblem: 'firm' }])
      await jobs.planJob(personId, { dueAt: NOW, isAskedByPerson: true })
      expect(await take()).toMatchObject({ personId, tries: 0 })
    })

    test('the state of a check tells when it was tried, whether it runs and how it ended', async () => {
      const personId = await signInSomebody()
      expect(await jobs.readJob(personId)).toEqual({ outcome: 'missing' })
      await jobs.planJob(personId, { dueAt: at('08:59:00'), isAskedByPerson: true })
      const planned: JobState = {
        dueAt: at('08:59:00'),
        lockedUntil: null,
        isAskedByPerson: true,
        lastProblem: null,
        lastTriedAt: null,
      }
      expect(await readState(personId)).toEqual(planned)
      const running = await take()
      const ofRunning = { ...planned, dueAt: null, isAskedByPerson: false, lastTriedAt: NOW }
      expect(await readState(personId)).toEqual({ ...ofRunning, lockedUntil: LOCK_END })
      await jobs.failJob(running, { problem: 'unreachable', tries: 1, nextDueAt: NEXT_CHECK })
      expect(await readState(personId)).toEqual({ ...ofRunning, dueAt: NEXT_CHECK, lastProblem: 'unreachable' })
      await jobs.finishJob(await take(NEXT_CHECK), { nextDueAt: null, mail: null })
      expect(await readState(personId)).toEqual({ ...ofRunning, lastTriedAt: NEXT_CHECK })
    })

    test('a problem that a newer version of this tool wrote is shown as an unexpected one', async () => {
      const personId = await planFor()
      await askDatabase(async (queries) => {
        await queries.update(jobTable).set({ lastProblem: 'from-the-future' })
      })
      expect((await readState(personId)).lastProblem).toBe('unexpected')
    })

    test('a check that was stopped in the middle is not counted as a try, and comes back', async () => {
      const personId = await planFor()
      await jobs.failJob(await take(), { problem: 'unreachable', tries: 2, nextDueAt: NOW })
      const stopped = await take()
      expect(await jobs.releaseJob(stopped, { nextDueAt: NOW })).toEqual(SAVED)
      expect(await readState(personId)).toMatchObject({ dueAt: NOW, lockedUntil: null, lastProblem: 'unreachable' })
      expect(await take()).toEqual(stopped)
      expect(await jobs.releaseJob({ ...stopped, lockedUntil: at('09:05:00') }, { nextDueAt: NOW })).toEqual(LOST)
    })

    test('a person who waits for a check that was stopped still waits, and comes first again', async () => {
      const waiting = await planFor(NOW, true)
      const stopped = await take()
      expect(stopped).toMatchObject({ personId: waiting, wasAskedByPerson: true })
      expect(await jobs.releaseJob(stopped, { nextDueAt: NOW })).toEqual(SAVED)
      expect(await readState(waiting)).toMatchObject({ dueAt: NOW, lockedUntil: null, isAskedByPerson: true })
      await planFor(at('08:00:00'))
      expect((await take()).personId).toBe(waiting)
    })

    test.each([
      ['fails', (job: TakenJob) => jobs.failJob(job, { problem: 'sign-in', tries: 1, nextDueAt: null })],
      ['ends without emails', (job: TakenJob) => jobs.finishJob(job, { nextDueAt: NEXT_CHECK, mail: null })],
      ['is stopped', (job: TakenJob) => jobs.releaseJob(job, { nextDueAt: NEXT_CHECK })],
    ])('what is planned while a check runs is not lost when the check %s', async (_name, end) => {
      const personId = await planFor()
      const running = await take()
      await jobs.planJob(personId, { dueAt: at('09:00:30'), isAskedByPerson: true })
      expect(await jobsOfOther.takeDueJob({ now: at('09:01:00'), lateSince: NOTHING_IS_LATE })).toMatchObject({
        outcome: 'nothing-due',
      })
      await end(running)
      expect(await readState(personId)).toMatchObject({ dueAt: at('09:00:30'), isAskedByPerson: true })
    })

    test('a wish for new emails during a check is answered by the emails of this check', async () => {
      const personId = await planFor()
      const running = await take()
      await jobs.planJob(personId, { dueAt: at('09:01:00'), isAskedByPerson: true })
      const mail = makeMail(['a'])
      mail.lastFetch.fetchedAt = at('09:01:00')
      expect(await jobs.finishJob(running, { nextDueAt: NEXT_CHECK, mail })).toEqual(SAVED)
      expect(await readState(personId)).toMatchObject({ dueAt: NEXT_CHECK, isAskedByPerson: false })
    })

    test('a wish that came after the emails were read gets its own check', async () => {
      const personId = await planFor()
      const running = await take()
      await jobs.planJob(personId, { dueAt: at('09:01:01'), isAskedByPerson: true })
      const mail = makeMail(['a'])
      mail.lastFetch.fetchedAt = at('09:01:00')
      await jobs.finishJob(running, { nextDueAt: NEXT_CHECK, mail })
      expect(await readState(personId)).toMatchObject({ dueAt: at('09:01:01'), isAskedByPerson: true })
    })

    test('a worker that was too slow saves nothing, because another one has its job', async () => {
      const personId = await planFor()
      const slow = await take()
      const quick = await take(LOCK_END, jobsOfOther)
      expect(await jobs.finishJob(slow, { nextDueAt: NEXT_CHECK, mail: makeMail(['slow']) })).toEqual(LOST)
      expect(await jobs.failJob(slow, { problem: 'too-slow', tries: 1, nextDueAt: null })).toEqual(LOST)
      expect(await readThreadIds(personId)).toEqual([])
      expect((await readConnection(personId)).lastFetch).toBeNull()
      expect(await jobsOfOther.finishJob(quick, { nextDueAt: NEXT_CHECK, mail: makeMail(['quick']) })).toEqual(SAVED)
      expect(await readThreadIds(personId)).toEqual(['quick'])
      expect(await jobsOfOther.finishJob(quick, { nextDueAt: null, mail: makeMail(['twice']) })).toEqual(LOST)
    })

    test('a worker can ask whether its job is still its own, also after the person is gone', async () => {
      const held = { outcome: 'held' }
      await planFor()
      const slow = await take()
      expect(await jobs.askForJob(slow)).toEqual(held)
      const quick = await take(LOCK_END, jobsOfOther)
      expect(await jobs.askForJob(slow)).toEqual(LOST)
      expect(await jobsOfOther.askForJob(quick)).toEqual(held)
      await jobsOfOther.finishJob(quick, { nextDueAt: NEXT_CHECK, mail: null })
      expect(await jobs.askForJob(quick)).toEqual(LOST)
      const personId = await planFor()
      const ofPersonWhoLeaves = await take()
      await people.deletePerson(personId)
      expect(await jobs.askForJob(ofPersonWhoLeaves)).toEqual(LOST)
    })

    test('the emails, the place at Gmail and the next check are saved together', async () => {
      const personId = await planFor()
      const mail = makeMail(['a', 'b'])
      expect(await jobs.finishJob(await take(), { nextDueAt: NEXT_CHECK, mail })).toEqual(SAVED)
      expect(await readThreadIds(personId)).toEqual(['a', 'b'])
      expect(await readConnection(personId)).toMatchObject({
        lastFetch: mail.lastFetch,
        historyId: '1005',
        fullFetchAt: NOW,
      })
    })

    test('a check of the changes adds and removes threads, and keeps the time of the last full fetch', async () => {
      const [personId, otherId] = [await planFor(), await signInSomebody()]
      await people.storeOf(otherId).saveThreads([makeThread('a')], NOW)
      await jobs.finishJob(await take(), { nextDueAt: NOW, mail: makeMail(['a', 'b', 'c']) })
      const later = makeMail(['c', 'a'])
      const mail = {
        ...later,
        threads: [makeThread('c', 'Is it still planned?')],
        lastFetch: { ...later.lastFetch, fetchedAt: NEXT_CHECK },
        historyId: '1010',
        isFullFetch: false,
      }
      expect(await jobs.finishJob(await take(), { nextDueAt: null, mail })).toEqual(SAVED)
      expect(await people.storeOf(personId).readThreads()).toMatchObject({
        threads: [
          { thread: { id: 'a' }, fetchedAt: NOW },
          { thread: { id: 'c', emails: [{ body: 'Is it still planned?' }] }, fetchedAt: NEXT_CHECK },
        ],
      })
      expect(await readConnection(personId)).toMatchObject({ historyId: '1010', fullFetchAt: NOW })
      expect(await readThreadIds(otherId)).toEqual(['a'])
    })

    test('a thread that is removed takes its results with it, and the choices of the person stay', async () => {
      const personId = await planFor()
      await jobs.finishJob(await take(), { nextDueAt: NOW, mail: makeMail(['a']) })
      const store = people.storeOf(personId)
      const result = { outcome: 'checked' as const, found: [] }
      await store.saveCheck({ threadId: 'a', finder: 'some-finder', contentHash: 'some-hash', result, checkedAt: NOW })
      await store.changeMark({ questionId: 'a-1', mark: { kind: 'answered' }, seenVersion: 0, changedAt: NOW })
      expect(await jobs.finishJob(await take(), { nextDueAt: NOW, mail: makeMail([]) })).toEqual(SAVED)
      expect(await readThreadIds(personId)).toEqual([])
      expect(await store.readChecks('some-finder')).toEqual({ outcome: 'read', checks: [] })
      expect(await store.readMarks()).toMatchObject({ marks: { 'a-1': { mark: { kind: 'answered' } } } })
    })

    test('the time of the last email is kept with the thread, also when only an email without text is new', async () => {
      const personId = await planFor()
      const readTimes = () =>
        askDatabase(async (queries) => {
          const rows = await queries
            .select()
            .from(threadTable)
            .where(eq(threadTable.mailboxId, `person:${personId}`))
            .orderBy(threadTable.threadId)
          return rows.map(({ threadId, lastEmailAt }) => [threadId, lastEmailAt?.toISOString() ?? null])
        })
      const times = { a: at('07:00:00'), b: at('07:30:00') }
      const first = makeMail(['a', 'b'], { lastEmailAtOf: { a: times.a, 'without-text': NOW } })
      await jobs.finishJob(await take(), { nextDueAt: NOW, mail: first })
      expect(await readTimes()).toEqual([
        ['a', times.a],
        ['b', null],
      ])
      await jobs.finishJob(await take(), {
        nextDueAt: NOW,
        mail: makeMail(['a', 'b'], { isFullFetch: false, lastEmailAtOf: { b: times.b } }),
      })
      expect(await readTimes()).toEqual(Object.entries(times))
    })

    test('a question that waits for longer than Gmail lists its email stays, with its result and its choice', async () => {
      const personId = await planFor()
      const store = people.storeOf(personId)
      await jobs.finishJob(await take(), { nextDueAt: NOW, mail: makeMail(['waiting', 'listed']) })
      const result = { outcome: 'checked' as const, found: [] }
      const check = { threadId: 'waiting', finder: 'some-finder', contentHash: 'some-hash', result, checkedAt: NOW }
      await store.saveCheck(check)
      await store.changeMark({
        questionId: 'w-1',
        mark: { kind: 'waiting', on: 'Tom' },
        seenVersion: 0,
        changedAt: NOW,
      })
      const mail = makeMail(['listed'])
      mail.lastFetch.fetchedAt = '2026-12-05T09:00:00.000Z'
      expect(await jobs.finishJob(await take(), { nextDueAt: NOW, mail })).toEqual(SAVED)
      expect(await readThreadIds(personId)).toEqual(['listed', 'waiting'])
      expect((await readConnection(personId)).lastFetch).toEqual({
        ...mail.lastFetch,
        threadIds: ['listed', 'waiting'],
      })
      expect(await store.readChecks('some-finder')).toMatchObject({ checks: [{ threadId: 'waiting' }] })
      expect(await store.readMarks()).toMatchObject({ marks: { 'w-1': { mark: { kind: 'waiting' } } } })
    })

    test('a check without new emails keeps everything that was fetched', async () => {
      const personId = await planFor()
      await jobs.finishJob(await take(), { nextDueAt: NOW, mail: makeMail(['a']) })
      const before = await readConnection(personId)
      await jobs.finishJob(await take(), { nextDueAt: NOW, mail: null })
      await jobs.failJob(await take(), { problem: 'unreachable', tries: 1, nextDueAt: NOW })
      expect(await readConnection(personId)).toEqual(before)
      expect(await readThreadIds(personId)).toEqual(['a'])
    })

    test('a result is saved completely or not at all', async () => {
      const personId = await planFor()
      const running = await take()
      await askDatabase(async (queries) => {
        await queries.execute(
          sql`create function refuse_to_note() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`,
        )
        await queries.execute(
          sql`create trigger refuses_to_note before update on gmail_connection for each row execute function refuse_to_note()`,
        )
      })
      const refused = await jobs.finishJob(running, { nextDueAt: NEXT_CHECK, mail: makeMail(['a']) })
      await askDatabase(async (queries) => queries.execute(sql`drop function refuse_to_note cascade`))
      expect(refused).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table job') })
      expect(JSON.stringify(refused)).not.toMatch(/visit|Clients/)
      expect(await readThreadIds(personId)).toEqual([])
      expect(await readJobs(personId)).toMatchObject([{ dueAt: null, lockedUntil: new Date(LOCK_END) }])
      expect(await jobs.finishJob(running, { nextDueAt: NEXT_CHECK, mail: makeMail(['a']) })).toEqual(SAVED)
    })

    test('emails are not saved when the permission was withdrawn while they were read', async () => {
      const personId = await planFor()
      await jobs.finishJob(await take(), { nextDueAt: NOW, mail: makeMail(['a']) })
      const running = await take()
      await people.changeToken(personId, 'sealed', { needsSignIn: true })
      const before = await readConnection(personId)
      expect(await jobs.finishJob(running, { nextDueAt: NEXT_CHECK, mail: makeMail(['b']) })).toEqual(SAVED)
      expect(await readThreadIds(personId)).toEqual(['a'])
      expect(await readConnection(personId)).toEqual(before)
      expect(await readJobs(personId)).toMatchObject([{ dueAt: new Date(NEXT_CHECK), lockedUntil: null }])
    })

    test('a check that ends after its person was deleted writes nothing', async () => {
      const personId = await planFor()
      const running = await take()
      await people.deletePerson(personId)
      expect(await readJobs(personId)).toEqual([])
      expect(await jobs.finishJob(running, { nextDueAt: NEXT_CHECK, mail: makeMail(['a']) })).toEqual(LOST)
      expect(await jobs.failJob(running, { problem: 'sign-in', tries: 1, nextDueAt: null })).toEqual(LOST)
      expect(await readThreadIds(personId)).toEqual([])
      expect(await readJobs(personId)).toEqual([])
    })

    test('a check that ends while its person is deleted leaves nothing behind', async () => {
      for (let round = 0; round < ROUNDS_OF_A_RACE; round += 1) {
        const personId = await planFor()
        const running = await take()
        const [deleted, finished] = await Promise.all([
          people.deletePerson(personId),
          jobsOfOther.finishJob(running, { nextDueAt: NEXT_CHECK, mail: makeMail(['a']) }),
          jobs.planJob(personId, { dueAt: NOW, isAskedByPerson: true }),
        ])
        expect(deleted).toEqual(SAVED)
        expect(['saved', 'job-lost']).toContain(finished.outcome)
        expect(await readThreadIds(personId)).toEqual([])
        expect(await readJobs(personId)).toEqual([])
      }
    })

    test('the people whose mailbox nobody plans to check are found, so a new worker can plan it', async () => {
      const SINCE = at('08:00:00')
      const without = await signInSomebody()
      await planFor(NEXT_CHECK)
      const running = await planFor(NOW, true)
      const ended = await planFor(at('07:00:00'))
      await signInSomebody(at('07:59:59'))
      const withoutPermission = await signInSomebody()
      expect((await take()).personId).toBe(running)
      await jobs.failJob(await take(), { problem: 'client', tries: 1, nextDueAt: null })
      await people.changeToken(withoutPermission, 'sealed', { needsSignIn: true })
      const read = await jobs.readPeopleWithoutJob(SINCE)
      expect(read.outcome === 'read' && read.personIds.toSorted()).toEqual([without, ended].toSorted())
    })
  })
}
