import { and, eq, lte, sql } from 'drizzle-orm'
import { TransactionRollbackError } from 'drizzle-orm/errors'
import type { SpentCents } from '@open-requests/core/aiSpending'
import { NO_CONNECTION } from '@open-requests/core/people'
import { createTableQueries } from './askTable.ts'
import { keepOwner } from './mailboxRows.ts'
import type { Database, Queries } from './openDatabase.ts'
import type { HighestPrice, Spending } from './people.ts'
import { spending, spendingOfEverybody } from './tables.ts'

const RESERVED = { outcome: 'reserved' } as const
const LIMIT_REACHED = { outcome: 'limit-reached' } as const
const SAVED = { outcome: 'saved' } as const
const PERSON_IS_GONE = { outcome: 'person-is-gone' } as const

const addCents = (rows: SpentCents[]) => ({
  outcome: 'read' as const,
  cents: rows.reduce((sum, { cents }) => sum + cents, 0),
  centsOfEverybody: rows.reduce((sum, { centsOfEverybody }) => sum + centsOfEverybody, 0),
})

export const createSpending = (database: Database, personId: string): Spending => {
  const { ask, readTable } = createTableQueries(database)

  const reserveForEverybody = async (transaction: Queries, { day, cents }: HighestPrice, limit: number) => {
    await transaction.insert(spendingOfEverybody).values({ day, cents: 0 }).onConflictDoNothing()
    const sum = sql`${spendingOfEverybody.cents} + ${cents}`
    const reserved = await transaction
      .update(spendingOfEverybody)
      .set({ cents: sum })
      .where(and(eq(spendingOfEverybody.day, day), lte(sum, limit)))
      .returning({ day: spendingOfEverybody.day })
    return reserved.length > 0
  }

  const reserveForPerson = async (transaction: Queries, { day, finder, cents }: HighestPrice, limit: number) => {
    await transaction
      .insert(spending)
      .values({ personId, day, finder, inputTokens: 0, outputTokens: 0, cents: 0 })
      .onConflictDoNothing()
    const isDayOfPerson = and(eq(spending.personId, personId), eq(spending.day, day))
    const sumOfAllFinders = transaction
      .select({ cents: sql`sum(${spending.cents})` })
      .from(spending)
      .where(isDayOfPerson)
    const reserved = await transaction
      .update(spending)
      .set({ cents: sql`${spending.cents} + ${cents}` })
      .where(and(isDayOfPerson, eq(spending.finder, finder), lte(sql`(${sumOfAllFinders}) + ${cents}`, limit)))
      .returning({ day: spending.day })
    return reserved.length > 0
  }

  return {
    reserve: (price, { centsPerPersonAndDay, centsPerDay }) =>
      ask('spending', async (queries) => {
        try {
          return await queries.transaction(async (transaction) => {
            if (!(await keepOwner(transaction, personId))) return NO_CONNECTION
            const fitsForAll =
              (await reserveForEverybody(transaction, price, centsPerDay)) &&
              (await reserveForPerson(transaction, price, centsPerPersonAndDay))
            return fitsForAll ? RESERVED : transaction.rollback()
          })
        } catch (error) {
          if (error instanceof TransactionRollbackError) return LIMIT_REACHED
          throw error
        }
      }),
    readCents: (day) =>
      readTable('spending', addCents, async (queries) => {
        const ofPerson = await queries
          .select({ cents: spending.cents })
          .from(spending)
          .where(and(eq(spending.personId, personId), eq(spending.day, day)))
        const ofEverybody = await queries
          .select({ cents: spendingOfEverybody.cents })
          .from(spendingOfEverybody)
          .where(eq(spendingOfEverybody.day, day))
        return [
          ...ofPerson.map(({ cents }) => ({ cents, centsOfEverybody: 0 })),
          ...ofEverybody.map(({ cents }) => ({ cents: 0, centsOfEverybody: cents })),
        ]
      }),
    add: ({ day, finder, tokens, cents }) =>
      ask('spending', (queries) =>
        queries.transaction(async (transaction) => {
          await transaction
            .insert(spendingOfEverybody)
            .values({ day, cents })
            .onConflictDoUpdate({
              target: spendingOfEverybody.day,
              set: { cents: sql`${spendingOfEverybody.cents} + ${cents}` },
            })
          if (!(await keepOwner(transaction, personId))) return PERSON_IS_GONE
          await transaction
            .insert(spending)
            .values({ personId, day, finder, inputTokens: tokens.input, outputTokens: tokens.output, cents })
            .onConflictDoUpdate({
              target: [spending.personId, spending.day, spending.finder],
              set: {
                inputTokens: sql`${spending.inputTokens} + ${tokens.input}`,
                outputTokens: sql`${spending.outputTokens} + ${tokens.output}`,
                cents: sql`${spending.cents} + ${cents}`,
              },
            })
          return SAVED
        }),
      ),
  }
}
