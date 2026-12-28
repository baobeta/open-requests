import { openInMemoryDatabase } from './openDatabase.ts'
import { testStore } from './storeTests.ts'

testStore('an in-process database', openInMemoryDatabase)
