import { chooseDatabase } from '@open-requests/core/databaseChoice'
import { openDatabase, type Database } from './openDatabase.ts'
import { testStore } from './storeTests.ts'

const openOnServer = (): Database => {
  const choice = chooseDatabase(process.env)
  if (choice.outcome === 'failed' || choice.kind !== 'postgres')
    throw new Error('Run these tests with vp run store-check')
  return openDatabase(choice)
}

testStore('a Postgres server', () => ({ database: openOnServer(), databaseOfOther: openOnServer() }))
