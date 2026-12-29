import { randomUUID } from 'node:crypto'
import { and, eq, gte, sql, type SQL } from 'drizzle-orm'
import type { NextDue, SignOfLife } from '@open-requests/core/health'
import { lockJob, readStoredProblem } from '@open-requests/core/mailboxCheck'
import { nameMailboxOf, NO_CONNECTION, readFetchOfPerson } from '@open-requests/core/people'
import { createTableQueries } from './askTable.ts'
import type { CheckedMail, Jobs, TakenJob } from './jobs.ts'
import { keepOwner, removeUnlistedThreads, writeLastEmailTimes, writeThreads } from './mailboxRows.ts'
import type { Database, Queries } from './openDatabase.ts'
import { gmailConnection, job, person, workerSign } from './tables.ts'

const SAVED = { outcome: 'saved' } as const
const JOB_LOST = { outcome: 'job-lost' } as const
const HELD = { outcome: 'held' } as const
const KIND = 'check-mailbox'
const PROGRAM = 'worker'
const MISSING = { outcome: 'missing' } as const
const NOTHING_PLANNED: NextDue = { outcome: 'read', nextDueAt: null }

const isHeldBy = ({ jobId, lockedUntil }: TakenJob) =>
  and(eq(job.jobId, jobId), eq(job.lockedUntil, new Date(lockedUntil)))

const readyAt = sql<Date | null>`coalesce(${job.lockedUntil}, ${job.dueAt})`.mapWith(job.dueAt)

const readTime = (time: Date | null): string | null => time?.toISOString() ?? null

const writeTime = (time: string | null): Date | null => (time === null ? null : new Date(time))

const timeOf = (time: string | null) => sql.param(writeTime(time), job.dueAt)

const earlierOf = (time: string | null) => sql`least(${job.dueAt}, ${timeOf(time)})`

const wasPlannedBefore = (time: string) => sql`coalesce(${job.dueAt} <= ${timeOf(time)}, false)`

const planNext = (nextDueAt: string | null, mail: CheckedMail | null) => {
  if (mail === null) return { dueAt: earlierOf(nextDueAt) }
  const isAnswered = wasPlannedBefore(mail.lastFetch.fetchedAt)
  return {
    dueAt: sql`case when ${isAnswered} then ${timeOf(nextDueAt)} else ${earlierOf(nextDueAt)} end`,
    isAskedByPerson: sql`${job.isAskedByPerson} and not ${isAnswered}`,
  }
}

const readJobRow = ([found]: (typeof job.$inferSelect)[]) =>
  found
    ? {
        outcome: 'read' as const,
        job: {
          dueAt: readTime(found.dueAt),
          lockedUntil: readTime(found.lockedUntil),
          isAskedByPerson: found.isAskedByPerson,
          lastProblem: readStoredProblem(found.lastProblem),
          lastTriedAt: readTime(found.lastTriedAt),
        },
      }
    : MISSING

const takeFirstDue = async (
  queries: Queries,
  { now, lateSince }: { now: string; lateSince: string },
): Promise<TakenJob | null> => {
  const lockedUntil = lockJob(new Date(now))
  const firstDue = queries.$with('first_due').as(
    queries
      .select({ dueJobId: sql<string>`${job.jobId}`.as('due_job_id'), wasAskedByPerson: job.isAskedByPerson })
      .from(job)
      .where(sql`${readyAt} <= ${timeOf(now)}`)
      .orderBy(sql`(${job.isAskedByPerson} or ${readyAt} <= ${timeOf(lateSince)}) desc`, readyAt)
      .limit(1)
      .for('update', { skipLocked: true }),
  )
  const [taken] = await queries
    .with(firstDue)
    .update(job)
    .set({ lockedUntil: new Date(lockedUntil), dueAt: null, isAskedByPerson: false, lastTriedAt: new Date(now) })
    .from(firstDue)
    .where(eq(job.jobId, firstDue.dueJobId))
    .returning({
      jobId: job.jobId,
      personId: job.personId,
      tries: job.tries,
      wasAskedByPerson: firstDue.wasAskedByPerson,
    })
  return taken ? { ...taken, lockedUntil } : null
}

const readNextDue = async (queries: Queries): Promise<NextDue> => {
  const [next] = await queries
    .select({ readyAt })
    .from(job)
    .where(sql`${readyAt} is not null`)
    .orderBy(readyAt)
    .limit(1)
  return { outcome: 'read', nextDueAt: readTime(next?.readyAt ?? null) }
}

const writeMail = async (
  transaction: Queries,
  personId: string,
  { threads, lastEmailAtOf, lastFetch, historyId, isFullFetch }: CheckedMail,
): Promise<void> => {
  const [connection] = await transaction
    .select({ lastFetch: gmailConnection.lastFetch })
    .from(gmailConnection)
    .where(and(eq(gmailConnection.personId, personId), eq(gmailConnection.needsSignIn, false)))
    .for('update')
  if (connection === undefined) return
  const mailboxId = nameMailboxOf(personId)
  await writeThreads(transaction, mailboxId, threads, lastFetch.fetchedAt)
  await writeLastEmailTimes(transaction, mailboxId, lastEmailAtOf)
  const before = readFetchOfPerson(connection.lastFetch)
  await transaction
    .update(gmailConnection)
    .set({
      lastFetch: await removeUnlistedThreads(transaction, mailboxId, before, lastFetch),
      historyId,
      ...(isFullFetch && { fullFetchAt: new Date(lastFetch.fetchedAt) }),
    })
    .where(eq(gmailConnection.personId, personId))
}

export const createJobs = (database: Database): Jobs => {
  const { ask, readTable } = createTableQueries(database)

  const endJob = (
    taken: TakenJob,
    nextDueAt: string | null,
    result: { tries?: number; lastProblem?: string | null; isAskedByPerson?: SQL },
    mail: CheckedMail | null = null,
  ) =>
    ask('job', (queries) =>
      queries.transaction(async (transaction) => {
        const { personId } = taken
        if (!(await keepOwner(transaction, personId))) return JOB_LOST
        const ended = await transaction
          .update(job)
          .set({ ...planNext(nextDueAt, mail), lockedUntil: null, ...result })
          .where(isHeldBy(taken))
          .returning({ jobId: job.jobId })
        if (ended.length === 0) return JOB_LOST
        if (mail !== null) await writeMail(transaction, personId, mail)
        return SAVED
      }),
    )

  return {
    planJob: (personId, { dueAt, isAskedByPerson }) =>
      ask('job', (queries) =>
        queries.transaction(async (transaction) => {
          if (!(await keepOwner(transaction, personId))) return NO_CONNECTION
          await transaction
            .insert(job)
            .values({ jobId: randomUUID(), personId, kind: KIND, dueAt: new Date(dueAt), tries: 0, isAskedByPerson })
            .onConflictDoUpdate({
              target: job.personId,
              set: {
                dueAt: earlierOf(dueAt),
                tries: 0,
                isAskedByPerson: sql`${job.isAskedByPerson} or ${isAskedByPerson}`,
              },
            })
          return SAVED
        }),
      ),
    readJob: (personId) =>
      readTable('job', readJobRow, async (queries) => queries.select().from(job).where(eq(job.personId, personId))),
    readPeopleWithoutJob: (visitedSince) =>
      readTable(
        'job',
        (rows: { personId: string }[]) => ({ outcome: 'read', personIds: rows.map(({ personId }) => personId) }),
        async (queries) =>
          queries
            .select({ personId: person.personId })
            .from(person)
            .innerJoin(gmailConnection, eq(gmailConnection.personId, person.personId))
            .leftJoin(job, eq(job.personId, person.personId))
            .where(
              and(
                eq(gmailConnection.needsSignIn, false),
                gte(person.lastSignedInAt, new Date(visitedSince)),
                sql`${readyAt} is null`,
              ),
            ),
      ),
    takeDueJob: async (time) => {
      const exists = await database.exists()
      if (exists === false) return { ...NOTHING_PLANNED, outcome: 'nothing-due' }
      if (exists !== true) return exists
      return ask('job', async (queries) => {
        const taken = await takeFirstDue(queries, time)
        return taken === null
          ? { ...(await readNextDue(queries)), outcome: 'nothing-due' }
          : { outcome: 'taken', job: taken }
      })
    },
    readNextDue: async () => {
      const exists = await database.exists()
      if (exists === false) return NOTHING_PLANNED
      return exists === true ? ask('job', readNextDue) : exists
    },
    saveSignOfLife: (now) =>
      ask('worker_sign', async (queries) => {
        const aliveAt = new Date(now)
        await queries
          .insert(workerSign)
          .values({ program: PROGRAM, aliveAt })
          .onConflictDoUpdate({
            target: workerSign.program,
            set: { aliveAt: sql`greatest(${workerSign.aliveAt}, excluded.alive_at)` },
          })
        return SAVED
      }),
    readSignOfLife: () =>
      readTable(
        'worker_sign',
        ([sign]: { aliveAt: Date }[]): SignOfLife => ({ outcome: 'read', aliveAt: readTime(sign?.aliveAt ?? null) }),
        async (queries) =>
          queries.select({ aliveAt: workerSign.aliveAt }).from(workerSign).where(eq(workerSign.program, PROGRAM)),
      ),
    askForJob: (taken) =>
      ask('job', async (queries) => {
        const held = await queries.select({ jobId: job.jobId }).from(job).where(isHeldBy(taken))
        return held.length === 0 ? JOB_LOST : HELD
      }),
    finishJob: (taken, { nextDueAt, mail }) => endJob(taken, nextDueAt, { tries: 0, lastProblem: null }, mail),
    releaseJob: (taken, { nextDueAt }) =>
      endJob(taken, nextDueAt, { isAskedByPerson: sql`${job.isAskedByPerson} or ${taken.wasAskedByPerson}` }),
    failJob: (taken, { problem, tries, nextDueAt }) => endJob(taken, nextDueAt, { tries, lastProblem: problem }),
  }
}
