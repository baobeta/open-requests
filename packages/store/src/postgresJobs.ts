import { randomUUID } from 'node:crypto'
import { and, eq, gte, sql } from 'drizzle-orm'
import { lockJob } from '@open-requests/core/mailboxCheck'
import { nameMailboxOf, NO_CONNECTION } from '@open-requests/core/people'
import { createTableQueries } from './askTable.ts'
import type { CheckedMail, Jobs, NothingDue, TakenJob } from './jobs.ts'
import { keepOwner, removeOtherThreads, writeThreads } from './mailboxRows.ts'
import type { Database, Queries } from './openDatabase.ts'
import { gmailConnection, job, person } from './tables.ts'

const SAVED = { outcome: 'saved' } as const
const JOB_LOST = { outcome: 'job-lost' } as const
const KIND = 'check-mailbox'
const NOTHING_PLANNED: NothingDue = { outcome: 'nothing-due', nextDueAt: null }

const readyAt = sql<Date | null>`coalesce(${job.lockedUntil}, ${job.dueAt})`.mapWith(job.dueAt)

const writeTime = (time: string | null): Date | null => (time === null ? null : new Date(time))

const earlierOf = (time: string | null) => sql`least(${job.dueAt}, ${sql.param(writeTime(time), job.dueAt)})`

const takeFirstDue = async (queries: Queries, now: string): Promise<TakenJob | null> => {
  const lockedUntil = lockJob(new Date(now))
  const firstDue = queries
    .select({ jobId: job.jobId })
    .from(job)
    .where(sql`${readyAt} <= ${sql.param(new Date(now), job.dueAt)}`)
    .orderBy(sql`${job.isAskedByPerson} desc`, readyAt)
    .limit(1)
    .for('update', { skipLocked: true })
  const [taken] = await queries
    .update(job)
    .set({ lockedUntil: new Date(lockedUntil), dueAt: null, isAskedByPerson: false })
    .where(eq(job.jobId, sql`(${firstDue})`))
    .returning({ jobId: job.jobId, personId: job.personId, tries: job.tries })
  return taken ? { ...taken, lockedUntil } : null
}

const findNextDue = async (queries: Queries): Promise<NothingDue> => {
  const [next] = await queries
    .select({ readyAt })
    .from(job)
    .where(sql`${readyAt} is not null`)
    .orderBy(readyAt)
    .limit(1)
  return { outcome: 'nothing-due', nextDueAt: next?.readyAt?.toISOString() ?? null }
}

const writeMail = async (
  transaction: Queries,
  personId: string,
  { threads, lastFetch, historyId, isFullFetch }: CheckedMail,
): Promise<void> => {
  const allowed = await transaction
    .update(gmailConnection)
    .set({ lastFetch, historyId, ...(isFullFetch && { fullFetchAt: new Date(lastFetch.fetchedAt) }) })
    .where(and(eq(gmailConnection.personId, personId), eq(gmailConnection.needsSignIn, false)))
    .returning({ personId: gmailConnection.personId })
  if (allowed.length === 0) return
  const mailboxId = nameMailboxOf(personId)
  await writeThreads(transaction, mailboxId, threads, lastFetch.fetchedAt)
  await removeOtherThreads(transaction, mailboxId, lastFetch.threadIds)
}

export const createJobs = (database: Database): Jobs => {
  const { ask, readTable } = createTableQueries(database)

  const endJob = (
    { jobId, personId, lockedUntil }: TakenJob,
    end: { nextDueAt: string | null; tries: number; lastProblem: string | null },
    mail: CheckedMail | null,
  ) =>
    ask('job', (queries) =>
      queries.transaction(async (transaction) => {
        if (!(await keepOwner(transaction, personId))) return JOB_LOST
        const { nextDueAt, tries, lastProblem } = end
        const ended = await transaction
          .update(job)
          .set({ dueAt: earlierOf(nextDueAt), lockedUntil: null, tries, lastProblem })
          .where(and(eq(job.jobId, jobId), eq(job.lockedUntil, new Date(lockedUntil))))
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
    takeDueJob: async (now) => {
      const exists = await database.exists()
      if (exists === false) return NOTHING_PLANNED
      if (exists !== true) return exists
      return ask('job', async (queries) => {
        const taken = await takeFirstDue(queries, now)
        return taken === null ? findNextDue(queries) : { outcome: 'taken', job: taken }
      })
    },
    finishJob: (taken, { nextDueAt, mail }) => endJob(taken, { nextDueAt, tries: 0, lastProblem: null }, mail),
    failJob: (taken, { problem, tries, nextDueAt }) => endJob(taken, { nextDueAt, tries, lastProblem: problem }, null),
  }
}
