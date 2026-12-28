import { afterAll, describe, expect, test } from 'vite-plus/test'
import { migrate } from './migrate.ts'
import type { Database } from './openDatabase.ts'

const LONGEST_TEST_IN_MILLISECONDS = 60_000

export const testStore = (name: string, openDatabase: () => Database): void => {
  describe(name, { timeout: LONGEST_TEST_IN_MILLISECONDS }, () => {
    const database = openDatabase()
    afterAll(() => database.close())

    test('has every table once, also after the migrations ran twice', async () => {
      const opened = await database.open()
      if (opened.outcome === 'failed') throw new Error(opened.reason)
      await migrate(opened.queries)
      const tables = await opened.queries.introspection.getTables()
      await opened.release()
      expect(tables.map((table) => table.name).toSorted()).toEqual(['draft', 'mark', 'thread', 'thread_check'])
    })
  })
}
