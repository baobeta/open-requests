import { and, eq, sql } from 'drizzle-orm'
import type { SpentCents } from '@open-requests/core/aiSpending'
import { NO_CONNECTION } from '@open-requests/core/people'
import { createTableQueries } from './askTable.ts'
import { keepOwner } from './mailboxRows.ts'
import type { Database } from './openDatabase.ts'
import type { Spending } from './people.ts'
import { spending, spendingOfEverybody } from './tables.ts'

const SAVED = { outcome: 'saved' } as const

const addCents = (rows: SpentCents[]) => ({
  outcome: 'read' as const,
  cents: rows.reduce((sum, { cents }) => sum + cents, 0),
  centsOfEverybody: rows.reduce((sum, { centsOfEverybody }) => sum + centsOfEverybody, 0),
})

export const createSpending = (database: Database, personId: string): Spending => {
  const { ask, readTable } = createTableQueries(database)
  return {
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
          if (!(await keepOwner(transaction, personId))) return NO_CONNECTION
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
