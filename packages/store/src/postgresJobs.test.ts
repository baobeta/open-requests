import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vite-plus/test'
import { testJobs } from './jobTests.ts'
import { openDatabase, openInMemoryDatabase } from './openDatabase.ts'
import { createJobs } from './postgresJobs.ts'

const NOW = '2026-11-12T09:00:00.000Z'

testJobs('jobs in an in-process database', () => {
  const database = openInMemoryDatabase()
  return { database, databaseOfOther: database }
})

test('a worker that finds no database creates none', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'open-requests-no-jobs-'))
  const address = pathToFileURL(join(directory, 'database')).href
  const jobs = createJobs(openDatabase({ outcome: 'chosen', kind: 'other-folder', address }))
  expect(await jobs.takeDueJob({ now: NOW, lateSince: NOW })).toEqual({ outcome: 'nothing-due', nextDueAt: null })
  expect(await jobs.readPeopleWithoutJob(NOW)).toEqual({ outcome: 'read', personIds: [] })
  expect(await readdir(directory)).toEqual([])
  await rm(directory, { recursive: true })
})

test('a database that cannot be opened is a failure and not an error', async () => {
  const address = 'postgres://mia:some-password@127.0.0.1:9/requests'
  const database = openDatabase({ outcome: 'chosen', kind: 'postgres', address })
  expect(await createJobs(database).takeDueJob({ now: NOW, lateSince: NOW })).toEqual({
    outcome: 'failed',
    reason: 'The database could not be opened (ECONNREFUSED)',
  })
  await database.close()
})
