import { randomUUID } from 'node:crypto'
import { eq, lt } from 'drizzle-orm'
import { LONGEST_SIGN_IN_IN_MINUTES } from '@open-requests/core/gmailSignIn'
import { nameMailboxOf, NO_CONNECTION, readFetchOfPerson } from '@open-requests/core/people'
import { createTableQueries } from './askTable.ts'
import type { Database } from './openDatabase.ts'
import type { People } from './people.ts'
import { createStore } from './postgresStore.ts'
import { draft, gmailConnection, mark, person, session, signInAttempt, thread } from './tables.ts'

const LONGEST_SIGN_IN_IN_MILLISECONDS = LONGEST_SIGN_IN_IN_MINUTES * 60_000

const SAVED = { outcome: 'saved' } as const
const MISSING = { outcome: 'missing' } as const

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

const readConnectionRow = ([found]: ConnectionRow[]) =>
  found
    ? {
        outcome: 'read' as const,
        connection: {
          sealedToken: found.sealedToken,
          grantedAt: found.grantedAt.toISOString(),
          needsSignIn: found.needsSignIn,
          lastFetch: readFetchOfPerson(found.lastFetch),
        },
      }
    : MISSING

export const createPeople = (database: Database): People => {
  const { ask, readTable } = createTableQueries(database)

  return {
    saveAttempt: ({ createdAt, ...attempt }) =>
      ask('sign_in_attempt', async (queries) => {
        const startedAt = new Date(createdAt)
        const oldestInTime = new Date(startedAt.getTime() - LONGEST_SIGN_IN_IN_MILLISECONDS)
        await queries.delete(signInAttempt).where(lt(signInAttempt.createdAt, oldestInTime))
        await queries.insert(signInAttempt).values({ ...attempt, createdAt: startedAt })
        return SAVED
      }),
    takeAttempt: (stateHash) =>
      ask('sign_in_attempt', async (queries) => {
        const [taken] = await queries.delete(signInAttempt).where(eq(signInAttempt.stateHash, stateHash)).returning()
        return taken ? { outcome: 'taken', attempt: { ...taken, createdAt: taken.createdAt.toISOString() } } : MISSING
      }),
    signIn: ({ subject, address }, sealToken, now) =>
      ask('person', (queries) =>
        queries.transaction(async (transaction) => {
          const signedInAt = new Date(now)
          const latest = { address, lastSignedInAt: signedInAt }
          const [saved] = await transaction
            .insert(person)
            .values({ personId: randomUUID(), googleSubject: subject, firstSignedInAt: signedInAt, ...latest })
            .onConflictDoUpdate({ target: person.googleSubject, set: latest })
            .returning({ personId: person.personId, address: person.address })
          if (!saved) throw new Error('The database returned no person')
          if (sealToken !== null) {
            const granted = { sealedToken: sealToken(saved.personId), grantedAt: signedInAt, needsSignIn: false }
            await transaction
              .insert(gmailConnection)
              .values({ personId: saved.personId, ...granted })
              .onConflictDoUpdate({ target: gmailConnection.personId, set: granted })
          }
          const [connection] = await transaction
            .select({ needsSignIn: gmailConnection.needsSignIn })
            .from(gmailConnection)
            .where(eq(gmailConnection.personId, saved.personId))
          return { outcome: 'signed-in', person: saved, hasToken: connection?.needsSignIn === false }
        }),
      ),
    startSession: (personId, tokenHash, now) =>
      ask('session', async (queries) => {
        const startedAt = new Date(now)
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
    readConnection: (personId) =>
      readTable('gmail_connection', readConnectionRow, async (queries) =>
        queries.select().from(gmailConnection).where(eq(gmailConnection.personId, personId)),
      ),
    saveConnection: (personId, change) =>
      ask('gmail_connection', async (queries) => {
        const changed = await queries
          .update(gmailConnection)
          .set(change)
          .where(eq(gmailConnection.personId, personId))
          .returning({ personId: gmailConnection.personId })
        return changed.length > 0 ? SAVED : NO_CONNECTION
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
    storeOf: (personId) => createStore(database, nameMailboxOf(personId)),
  }
}
