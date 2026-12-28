import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { describeBrokenRows, type TableName } from './storeFailure.ts'

export const storedTimeSchema = z.date().transform((time) => time.toISOString())

export const readableRows = <Row>(schema: z.ZodType<Row>, rows: unknown[]): Row[] =>
  rows.map((row) => schema.safeParse(row)).flatMap(({ data }) => (data === undefined ? [] : [data]))

export const readRows = <Row>(
  table: TableName,
  schema: z.ZodType<Row>,
  rows: unknown[],
): { outcome: 'read'; rows: Row[] } | Failure => {
  const readable = readableRows(schema, rows)
  const brokenCount = rows.length - readable.length
  return brokenCount > 0 ? describeBrokenRows(table, brokenCount) : { outcome: 'read', rows: readable }
}
