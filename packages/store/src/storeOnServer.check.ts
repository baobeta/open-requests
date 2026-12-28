import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { expect, test, vi } from 'vite-plus/test'
import { makeCase } from '@open-requests/core/case'
import { chooseDatabase } from '@open-requests/core/databaseChoice'
import { testJobs } from './jobTests.ts'
import { openDatabase, useAndRelease, type Database } from './openDatabase.ts'
import { testPeople } from './peopleTests.ts'
import { createJobs } from './postgresJobs.ts'
import { createPeople } from './postgresPeople.ts'
import { createStore } from './postgresStore.ts'
import { testStore } from './storeTests.ts'

const PROGRAMS_AT_ONCE = 8
const NOW = '2026-11-12T09:00:00.000Z'

const readServerAddress = (): string => {
  const choice = chooseDatabase(process.env)
  if (choice.outcome === 'failed' || choice.kind !== 'postgres')
    throw new Error('Run these tests with vp run store-check')
  return choice.address
}

const openOnServer = (address = readServerAddress()): Database =>
  openDatabase({ outcome: 'chosen', kind: 'postgres', address })

testStore('a Postgres server', () => ({ database: openOnServer(), databaseOfOther: openOnServer() }))
testPeople('people on a Postgres server', () => ({ database: openOnServer(), databaseOfOther: openOnServer() }))
testJobs('jobs on a Postgres server', () => ({ database: openOnServer(), databaseOfOther: openOnServer() }))

test('a worker takes the next job at once while another one is still taking the first', async () => {
  const [database, databaseOfOther] = [openOnServer(), openOnServer()]
  const [people, jobs] = [createPeople(database), createJobs(database)]
  const planFor = async (dueAt: string): Promise<string> => {
    const subject = randomUUID()
    const signedIn = await people.signIn({ subject, address: 'mia@firm.example' }, { seal: () => 'sealed' }, NOW)
    if (signedIn.outcome !== 'signed-in') throw new Error('Not signed in')
    await jobs.planJob(signedIn.person.personId, { dueAt, isAskedByPerson: false })
    return signedIn.person.personId
  }
  const opened = await databaseOfOther.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  const taken = await useAndRelease(opened, async (queries) => {
    await queries.execute(sql`delete from person`)
    const first = await planFor('2026-11-12T07:00:00.000Z')
    const second = await planFor('2026-11-12T08:00:00.000Z')
    return queries.transaction(async (transaction) => {
      await transaction.execute(sql`select 1 from job where person_id = ${first} for update`)
      return { second, next: await jobs.takeDueJob({ now: NOW, lateSince: NOW }) }
    })
  })
  expect(taken.next).toMatchObject({ outcome: 'taken', job: { personId: taken.second } })
  await Promise.all([database.close(), databaseOfOther.close()])
})

test('many programs that start at once on an empty database all come up', async () => {
  const name = `empty-${randomUUID()}`
  const server = openOnServer()
  const opened = await server.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  await useAndRelease(opened, (queries) => queries.execute(sql`create database ${sql.identifier(name)}`))
  await server.close()
  const address = new URL(readServerAddress())
  address.pathname = name
  const programs = Array.from({ length: PROGRAMS_AT_ONCE }, () => openOnServer(address.href))
  const openings = await Promise.all(programs.map((program) => program.open()))
  for (const opening of openings) if (opening.outcome === 'opened') await opening.release()
  await Promise.all(programs.map((program) => program.close()))
  expect(openings.map(({ outcome }) => outcome)).toEqual(programs.map(() => 'opened'))
})

test('a connection that the server ends in the middle of a change does not stop the program', async () => {
  const database = openOnServer()
  const [changing, other] = [await database.open(), await database.open()]
  if (changing.outcome === 'failed' || other.outcome === 'failed') throw new Error('The database did not open')
  const change = useAndRelease(changing, (queries) =>
    queries.transaction(async (transaction) => {
      const own = await transaction.execute(sql`select pg_backend_pid() as id`)
      const [{ id }] = (own as unknown as { rows: [{ id: number }] }).rows
      await other.queries.execute(sql`select pg_terminate_backend(${id})`)
      await transaction.execute(sql`select 1`)
    }),
  )
  await expect(change).rejects.toThrow()
  await other.release()
  expect(await createStore(database, randomUUID()).readMarks()).toEqual({ outcome: 'read', marks: {} })
  await database.close()
})

test('a question that the server does not answer in time ends, and the next one is answered', async () => {
  const choice = { outcome: 'chosen', kind: 'postgres', address: readServerAddress() } as const
  const database = openDatabase(choice, { longestWaitForAnswer: 200 })
  const opened = await database.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  await expect(useAndRelease(opened, (queries) => queries.execute(sql`select pg_sleep(5)`))).rejects.toThrow()
  expect(await createStore(database, randomUUID()).readMarks()).toEqual({ outcome: 'read', marks: {} })
  await database.close()
})

test('a page that opens while a check saves gets the list and the emails of the same moment', async () => {
  const [database, databaseOfWorker] = [openOnServer(), openOnServer()]
  const people = createPeople(database)
  const subject = randomUUID()
  const signedIn = await people.signIn({ subject, address: 'mia@firm.example' }, { seal: () => 'sealed' }, NOW)
  if (signedIn.outcome !== 'signed-in') throw new Error('Not signed in')
  const { personId } = signedIn.person
  const { thread: visit } = makeCase('visit', 'direct', 'Visit', [])
  const lastFetch = { fetchedAt: NOW, query: '', label: 'Clients', threadIds: ['visit'], hasMore: false }
  await people.storeOf(personId).saveThreads([visit], NOW)
  const opened = await databaseOfWorker.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  const read = await useAndRelease(opened, async (queries) => {
    await queries.execute(
      sql`update gmail_connection set last_fetch = ${JSON.stringify(lastFetch)}::jsonb where person_id = ${personId}`,
    )
    const { reading } = await queries.transaction(async (transaction) => {
      await transaction.execute(sql`lock table thread in access exclusive mode`)
      const startedReading = people.readMailbox(personId)
      await vi.waitFor(async () => {
        const waiting = await transaction.execute(sql`select 1 from pg_locks where not granted`)
        expect((waiting as unknown as { rows: unknown[] }).rows).toHaveLength(1)
      })
      await transaction.execute(sql`delete from thread where mailbox_id = ${`person:${personId}`}`)
      await transaction.execute(sql`update gmail_connection set last_fetch = null where person_id = ${personId}`)
      return { reading: startedReading }
    })
    return reading
  })
  expect(read).toMatchObject({ connection: { lastFetch: { threadIds: ['visit'] } }, threads: [{ thread: visit }] })
  expect(await people.readMailbox(personId)).toMatchObject({ connection: { lastFetch: null }, threads: [] })
  await Promise.all([database.close(), databaseOfWorker.close()])
})
