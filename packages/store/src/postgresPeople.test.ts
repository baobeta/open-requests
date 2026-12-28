import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import { openDatabase, openInMemoryDatabase } from './openDatabase.ts'
import { testPeople } from './peopleTests.ts'
import { createPeople } from './postgresPeople.ts'

const LONGEST_TEST_IN_MILLISECONDS = 60_000
const NOW = '2026-11-12T09:00:00.000Z'
const TRACES = ['goner@mail.example', 'sealed-token-of-goner', 'Where is goner?']

testPeople('people in an in-process database', () => {
  const database = openInMemoryDatabase()
  return { database, databaseOfOther: database }
})

const listFilesWith = async (folder: string, words: string): Promise<string[]> => {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true })
  const paths = entries.filter((entry) => entry.isFile()).map(({ parentPath, name }) => join(parentPath, name))
  const texts = await Promise.all(paths.map((path) => readFile(path, 'latin1')))
  return paths.filter((_path, index) => texts[index]?.includes(words))
}

test(
  'what a deleted person had is no longer in the table files of a database folder, and others keep theirs',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async () => {
    const directory = await mkdtemp(join(tmpdir(), 'open-requests-traces-'))
    const folder = join(directory, 'database')
    const people = createPeople(
      openDatabase({ outcome: 'chosen', kind: 'other-folder', address: pathToFileURL(folder).href }),
    )
    const enter = async (name: string): Promise<string> => {
      const signedIn = await people.signIn(
        { subject: name, address: `${name}@mail.example` },
        { seal: () => `sealed-token-of-${name}` },
        NOW,
      )
      if (signedIn.outcome !== 'signed-in') throw new Error('Not signed in')
      const { personId } = signedIn.person
      const question = { day: '2026-11-02', from: inventedPeople.anna, to: [], body: `Where is ${name}?` }
      const { thread } = makeCase(`thread-of-${name}`, 'direct', 'Visit', [question])
      await people.storeOf(personId).saveThreads([thread], NOW)
      return personId
    }
    const personId = await enter('goner')
    const stayingId = await enter('stayer')
    const tables = join(folder, 'base')
    for (const words of TRACES) expect(await listFilesWith(tables, words)).not.toEqual([])

    expect(await people.deletePerson(personId)).toEqual({ outcome: 'saved' })
    expect(await people.removeTraces()).toEqual({ outcome: 'saved' })
    for (const words of TRACES) expect(await listFilesWith(tables, words)).toEqual([])
    expect(await people.storeOf(stayingId).readThreads()).toMatchObject({
      threads: [{ thread: { id: 'thread-of-stayer' } }],
    })
    expect(await people.readConnection(stayingId)).toMatchObject({
      connection: { sealedToken: 'sealed-token-of-stayer' },
    })
    await rm(directory, { recursive: true })
  },
)

test('asking for a session without a database finds nobody, and creates nothing', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'open-requests-no-people-'))
  const address = pathToFileURL(join(directory, 'database')).href
  const people = createPeople(openDatabase({ outcome: 'chosen', kind: 'other-folder', address }))
  expect(await people.readSession('some-hash')).toEqual({ outcome: 'missing' })
  expect(await people.readConnection('some-person')).toEqual({ outcome: 'missing' })
  expect(await readdir(directory)).toEqual([])
  await rm(directory, { recursive: true })
})

test('a database that cannot be opened is a failure and not an error', async () => {
  const address = 'postgres://mia:some-password@127.0.0.1:9/requests'
  const database = openDatabase({ outcome: 'chosen', kind: 'postgres', address })
  const people = createPeople(database)
  const failed = { outcome: 'failed', reason: 'The database could not be opened (ECONNREFUSED)' }
  expect(await people.readSession('some-hash')).toEqual(failed)
  expect(await people.takeAttempt('some-hash')).toEqual(failed)
  expect(await people.deletePerson('some-person')).toEqual(failed)
  expect(await people.removeTraces()).toEqual({ outcome: 'saved' })
  await database.close()
})
