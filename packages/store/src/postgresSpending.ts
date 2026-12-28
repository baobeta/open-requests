import { and, eq, sql } from 'drizzle-orm'
import { NO_CONNECTION } from '@open-requests/core/people'
import { createTableQueries } from './askTable.ts'
import { keepOwner } from './mailboxRows.ts'
import type { Database } from './openDatabase.ts'
import type { Spending } from './people.ts'
import { spending } from './tables.ts'

const SAVED = { outcome: 'saved' } as const

const addCents = (rows: { cents: number }[]) => ({
  outcome: 'read' as const,
  cents: rows.reduce((sum, { cents }) => sum + cents, 0),
})

export const createSpending = (database: Database, personId: string): Spending => {
  const { ask, readTable } = createTableQueries(database)
  return {
    readCents: (day) =>
      readTable('spending', addCents, async (queries) =>
        queries
          .select({ cents: spending.cents })
          .from(spending)
          .where(and(eq(spending.personId, personId), eq(spending.day, day))),
      ),
    add: ({ day, finder, tokens, cents }) =>
      ask('spending', (queries) =>
        queries.transaction(async (transaction) => {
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
