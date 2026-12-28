import type { Failure } from '@open-requests/core/commandResult'
import { describeTableFailure, type TableName } from '@open-requests/core/storeFailure'
import { nameCause } from './errorCause.ts'
import { useAndRelease, type Database, type Queries } from './openDatabase.ts'

export type TableQueries = {
  ask: <Answer>(table: TableName, use: (queries: Queries) => Promise<Answer>) => Promise<Answer | Failure>
  readTable: <Row, Entries>(
    table: TableName,
    readEntries: (rows: Row[]) => Entries,
    select: (queries: Queries) => Promise<Row[]>,
  ) => Promise<Entries | Failure>
}

export const createTableQueries = (database: Database): TableQueries => {
  const ask: TableQueries['ask'] = async (table, use) => {
    const opened = await database.open()
    if (opened.outcome === 'failed') return opened
    try {
      return await useAndRelease(opened, use)
    } catch (error) {
      return describeTableFailure(table, nameCause(error))
    }
  }
  return {
    ask,
    readTable: async (table, readEntries, select) => {
      const exists = await database.exists()
      if (exists === false) return readEntries([])
      return exists === true ? ask(table, async (queries) => readEntries(await select(queries))) : exists
    },
  }
}
