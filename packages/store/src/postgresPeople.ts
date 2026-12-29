import { randomUUID } from 'node:crypto'
import { and, desc, eq, inArray, lt, lte, or, sql } from 'drizzle-orm'
import { nameMailboxOf, readFetchOfPerson, type GmailConnection } from '@open-requests/core/people'
import { findLimitsOfEnded, MOST_STARTED_SIGN_INS } from '@open-requests/core/session'
import { readThreadRows } from '@open-requests/core/threadChecks'
import { createTableQueries } from './askTable.ts'
import { removeOldThreads, selectThreads } from './mailboxRows.ts'
import type { Database, Queries } from './openDatabase.ts'
import type { People } from './people.ts'
import { createSpending } from './postgresSpending.ts'
import { createStore } from './postgresStore.ts'
import { draft, gmailConnection, mark, person, session, signInAttempt, thread } from './tables.ts'

const SAVED = { outcome: 'saved' } as const
const MISSING = { outcome: 'missing' } as const
const SAME_MOMENT = { isolationLevel: 'repeatable read' } as const

type ConnectionRow = typeof gmailConnection.$inferSelect
type SessionRow = Pick<typeof session.$inferSelect, 'createdAt' | 'lastUsedAt'> &
  Pick<typeof person.$inferSelect, 'personId' | 'address'>

const readSessionRow = ([found]: SessionRow[]) =>
  found
    ? {
        outcome: 'read' as const,
        session: { createdAt: found.createdAt.toISOString(), lastUsedAt: found.lastUsedAt.toISOString() },
        person: { personId: found.personId, address: found.address },
      }
    : MISSING

const readPersonRow = ([found]: Omit<typeof person.$inferSelect, 'googleSubject' | 'firstSignedInAt'>[]) =>
  found
    ? { outcome: 'read' as const, person: { ...found, lastSignedInAt: found.lastSignedInAt.toISOString() } }
    : MISSING

const describeConnection = (found: ConnectionRow): GmailConnection => ({
  sealedToken: found.sealedToken,
  grantedAt: found.grantedAt.toISOString(),
  needsSignIn: found.needsSignIn,
  lastFetch: readFetchOfPerson(found.lastFetch),
  historyId: found.historyId,
  fullFetchAt: found.fullFetchAt?.toISOString() ?? null,
})

const readConnectionRow = ([found]: ConnectionRow[]) =>
  found ? { outcome: 'read' as const, connection: describeConnection(found) } : MISSING

const readMailboxRow = ([found]: { connection: ConnectionRow; threads: unknown[] }[]) =>
  found
    ? {
        outcome: 'read' as const,
        connection: describeConnection(found.connection),
        threads: readThreadRows(found.threads),
      }
    : MISSING

const removeEnded = async (queries: Queries, now: Date): Promise<void> => {
  const { startOfAttempt, startOfSession, lastUseOfSession } = findLimitsOfEnded(now)
  await queries.delete(signInAttempt).where(lt(signInAttempt.createdAt, new Date(startOfAttempt)))
  await queries
    .delete(session)
    .where(or(lte(session.createdAt, new Date(startOfSession)), lte(session.lastUsedAt, new Date(lastUseOfSession))))
}

const makeRoomForAttempt = async (queries: Queries): Promise<void> => {
  const tooMany = queries
    .select({ stateHash: signInAttempt.stateHash })
    .from(signInAttempt)
    .orderBy(desc(signInAttempt.createdAt))
    .offset(MOST_STARTED_SIGN_INS - 1)
  await queries.delete(signInAttempt).where(inArray(signInAttempt.stateHash, tooMany))
}

export const createPeople = (database: Database): People => {
  const { ask, readTable } = createTableQueries(database)

  return {
    saveAttempt: ({ createdAt, ...attempt }) =>
      ask('sign_in_attempt', async (queries) => {
        const startedAt = new Date(createdAt)
        await removeEnded(queries, startedAt)
        await makeRoomForAttempt(queries)
        await queries.insert(signInAttempt).values({ ...attempt, createdAt: startedAt })
        return SAVED
      }),
    takeAttempt: (stateHash) =>
      ask('sign_in_attempt', async (queries) => {
        const [taken] = await queries.delete(signInAttempt).where(eq(signInAttempt.stateHash, stateHash)).returning()
        return taken ? { outcome: 'taken', attempt: { ...taken, createdAt: taken.createdAt.toISOString() } } : MISSING
      }),
    signIn: ({ subject, address }, token, now) =>
      ask('person', (queries) =>
        queries.transaction(async (transaction) => {
          const signedInAt = new Date(now)
          const latest = { address, lastSignedInAt: signedInAt }
          if ('canOpen' in token) {
            const [known] = await transaction
              .select({ personId: person.personId, sealedToken: gmailConnection.sealedToken })
              .from(person)
              .innerJoin(gmailConnection, eq(gmailConnection.personId, person.personId))
              .where(and(eq(person.googleSubject, subject), eq(gmailConnection.needsSignIn, false)))
            if (!known || !token.canOpen(known.sealedToken, known.personId)) return { outcome: 'no-token' }
            const { personId } = known
            await transaction.update(person).set(latest).where(eq(person.personId, personId))
            return { outcome: 'signed-in', person: { personId, address } }
          }
          const [saved] = await transaction
            .insert(person)
            .values({ personId: randomUUID(), googleSubject: subject, firstSignedInAt: signedInAt, ...latest })
            .onConflictDoUpdate({ target: person.googleSubject, set: latest })
            .returning({ personId: person.personId, address: person.address })
          if (!saved) throw new Error('The database returned no person')
          const granted = { sealedToken: token.seal(saved.personId), grantedAt: signedInAt, needsSignIn: false }
          await transaction
            .insert(gmailConnection)
            .values({ personId: saved.personId, ...granted })
            .onConflictDoUpdate({ target: gmailConnection.personId, set: granted })
          return { outcome: 'signed-in', person: saved }
        }),
      ),
    startSession: (personId, tokenHash, now) =>
      ask('session', async (queries) => {
        const startedAt = new Date(now)
        await removeEnded(queries, startedAt)
        await queries.insert(session).values({ tokenHash, personId, createdAt: startedAt, lastUsedAt: startedAt })
        return SAVED
      }),
    readSession: (tokenHash) =>
      readTable('session', readSessionRow, async (queries) =>
        queries
          .select({
            createdAt: session.createdAt,
            lastUsedAt: session.lastUsedAt,
            personId: person.personId,
            address: person.address,
          })
          .from(session)
          .innerJoin(person, eq(person.personId, session.personId))
          .where(eq(session.tokenHash, tokenHash)),
      ),
    touchSession: (tokenHash, now) =>
      ask('session', async (queries) => {
        await queries
          .update(session)
          .set({ lastUsedAt: new Date(now) })
          .where(eq(session.tokenHash, tokenHash))
        return SAVED
      }),
    endSession: (tokenHash) =>
      ask('session', async (queries) => {
        await queries.delete(session).where(eq(session.tokenHash, tokenHash))
        return SAVED
      }),
    readPerson: (personId) =>
      readTable('person', readPersonRow, async (queries) =>
        queries
          .select({ personId: person.personId, address: person.address, lastSignedInAt: person.lastSignedInAt })
          .from(person)
          .where(eq(person.personId, personId)),
      ),
    readConnection: (personId) =>
      readTable('gmail_connection', readConnectionRow, async (queries) =>
        queries.select().from(gmailConnection).where(eq(gmailConnection.personId, personId)),
      ),
    readMailbox: (personId) =>
      readTable('gmail_connection', readMailboxRow, (queries) =>
        queries.transaction(async (transaction) => {
          const [connection] = await transaction
            .select()
            .from(gmailConnection)
            .where(eq(gmailConnection.personId, personId))
          if (connection === undefined) return []
          return [{ connection, threads: await selectThreads(transaction, nameMailboxOf(personId)) }]
        }, SAME_MOMENT),
      ),
    changeToken: (personId, seenSealedToken, change) =>
      ask('gmail_connection', async (queries) => {
        const isSeenToken = and(
          eq(gmailConnection.personId, personId),
          eq(gmailConnection.sealedToken, seenSealedToken),
        )
        const changed = await queries
          .update(gmailConnection)
          .set(change)
          .where(isSeenToken)
          .returning({ personId: gmailConnection.personId })
        return changed.length > 0 ? SAVED : { outcome: 'other-token-is-there' }
      }),
    requireSignIn: (subject) =>
      ask('gmail_connection', async (queries) => {
        const known = queries
          .select({ personId: person.personId })
          .from(person)
          .where(eq(person.googleSubject, subject))
        const changed = await queries
          .update(gmailConnection)
          .set({ needsSignIn: true })
          .where(inArray(gmailConnection.personId, known))
          .returning({ personId: gmailConnection.personId })
        return changed.length > 0 ? SAVED : MISSING
      }),
    deletePerson: (personId) =>
      ask('person', (queries) =>
        queries.transaction(async (transaction) => {
          const mailboxId = nameMailboxOf(personId)
          await transaction.delete(person).where(eq(person.personId, personId))
          await transaction.delete(thread).where(eq(thread.mailboxId, mailboxId))
          await transaction.delete(draft).where(eq(draft.mailboxId, mailboxId))
          await transaction.delete(mark).where(eq(mark.mailboxId, mailboxId))
          return SAVED
        }),
      ),
    removeOldThreads: async (rule) => {
      const exists = await database.exists()
      if (exists === false) return { outcome: 'removed', count: 0 }
      if (exists !== true) return exists
      return ask('thread', async (queries) => ({ outcome: 'removed', count: await removeOldThreads(queries, rule) }))
    },
    removeTraces: async () =>
      database.isFolder
        ? ask('person', async (queries) => {
            await queries.execute(sql`vacuum full`)
            await queries.execute(sql`checkpoint`)
            return SAVED
          })
        : SAVED,
    storeOf: (personId) => createStore(database, nameMailboxOf(personId), personId),
    spendingOf: (personId) => createSpending(database, personId),
    close: () => database.close(),
  }
}
