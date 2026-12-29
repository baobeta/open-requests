import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { chmod, mkdir, mkdtemp, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { sql } from 'drizzle-orm'
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import type { DatabaseChoice } from '@open-requests/core/databaseChoice'
import { listKnownMigrations } from './migrate.ts'
import { DATABASE_FOLDER, openDatabase, type Database } from './openDatabase.ts'
import { createStore } from './postgresStore.ts'
import { mark } from './tables.ts'

const LONGEST_TEST_IN_MILLISECONDS = 60_000
const SHORT_WAIT_IN_MILLISECONDS = 100
const PERMISSION_BITS = 0o777
const OPEN_TO_EVERYBODY = 0o755
const WORKSPACE_ROOT = fileURLToPath(new URL('../../../', import.meta.url))

vi.mock('node:fs/promises', async (importOriginal) => {
  const files = await importOriginal<typeof import('node:fs/promises')>()
  return { ...files, chmod: vi.fn(files.chmod) }
})

let directory = ''
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'open-requests-store-'))
})
afterEach(() => rm(directory, { recursive: true, force: true }))

const folder = () => join(directory, 'data', 'database')
const chooseFolder = (): DatabaseChoice => ({
  outcome: 'chosen',
  kind: 'other-folder',
  address: pathToFileURL(folder()).href,
})
const openFolder = (): Database => openDatabase(chooseFolder())

test('a folder without a database counts as up to date, and is not created by the question', async () => {
  expect(await openFolder().readState()).toEqual({ outcome: 'current' })
  expect(await readdir(directory)).toEqual([])
})

const countMarks = async (database: Database): Promise<number> => {
  const opened = await database.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  const rows = await opened.queries.select().from(mark)
  await opened.release()
  return rows.length
}

const addMark = async (database: Database, questionId: string): Promise<void> => {
  const opened = await database.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  await opened.queries.insert(mark).values({
    mailboxId: 'some-mailbox',
    questionKey: questionId,
    questionId,
    kind: 'answered',
    version: 1,
    changedAt: new Date('2026-11-12T09:00:00Z'),
  })
  await opened.release()
}

test('a folder that a newer version of this program changed is refused, and stays as it is', async () => {
  const database = openFolder()
  await addMark(database, 'some-question')
  const opened = await database.open()
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  const newer = Math.max(...listKnownMigrations()) + 1
  await opened.queries.execute(
    sql`insert into drizzle.__drizzle_migrations (hash, created_at) values ('newer', ${newer})`,
  )
  await opened.release()
  const refused = { outcome: 'failed', reason: expect.stringContaining('The database is newer than this program') }
  expect(await database.open()).toEqual(refused)
  expect(await openFolder().open()).toEqual(refused)
})

const runNode = promisify(execFile)
const ADD_MARKS_IN_OTHER_PROGRAM = `
  const [databaseModule, tablesModule, address, name, count] = process.argv.slice(1)
  const { openDatabase } = await import(databaseModule)
  const { mark } = await import(tablesModule)
  const database = openDatabase({ outcome: 'chosen', kind: 'other-folder', address })
  for (let index = 0; index < Number(count); index += 1) {
    const opened = await database.open()
    if (opened.outcome === 'failed') throw new Error(opened.reason)
    await opened.queries
      .insert(mark)
      .values({ mailboxId: 'some-mailbox', questionKey: name + index, questionId: name + index, kind: 'answered', version: 1, changedAt: new Date('2026-11-12T09:00:00Z') })
    await opened.release()
  }
`
const addMarksInOtherProgram = (name: string, count: number) =>
  runNode(process.execPath, [
    '--input-type=module',
    '--eval',
    ADD_MARKS_IN_OTHER_PROGRAM,
    new URL('./openDatabase.ts', import.meta.url).href,
    new URL('./tables.ts', import.meta.url).href,
    pathToFileURL(folder()).href,
    name,
    String(count),
  ])

const PRINT_PROCESS_ID = 'process.stdout.write(String(process.pid))'

const leaveLock = async (owner: string): Promise<void> => {
  await mkdir(join(directory, 'data'))
  await writeFile(`${folder()}.lock`, owner)
}

test('the database is kept in the data folder of the workspace', () => {
  expect(relative(WORKSPACE_ROOT, DATABASE_FOLDER)).toBe('data/database')
})

test('asking whether there is a database does not create one', async () => {
  expect(await openFolder().exists()).toBe(false)
  expect(await readdir(directory)).toEqual([])
})

test('a folder that cannot be read is a failure, and not an empty database', async () => {
  await writeFile(join(directory, 'data'), '')
  const refused = { outcome: 'failed', reason: 'The database could not be opened (ENOTDIR)' }
  expect(await openFolder().exists()).toEqual(refused)
  expect(await createStore(openFolder(), 'some-mailbox').readThreads()).toEqual(refused)
})

test(
  'what was saved is still there after a restart, and only the owner of the computer account can read it',
  async () => {
    await addMark(openFolder(), 'first')
    expect(await openFolder().exists()).toBe(true)
    expect(await countMarks(openFolder())).toBe(1)
    expect((await stat(folder())).mode & PERMISSION_BITS).toBe(0o700)
    expect(await readdir(join(directory, 'data'))).toEqual(['database'])
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test(
  'a folder that was open to other accounts is closed for them before anything is saved in it',
  async () => {
    await mkdir(folder(), { recursive: true })
    await chmod(folder(), OPEN_TO_EVERYBODY)
    await addMark(openFolder(), 'first')
    expect((await stat(folder())).mode & PERMISSION_BITS).toBe(0o700)
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test('a folder that cannot be closed for other accounts is not used', async () => {
  await mkdir(folder(), { recursive: true })
  vi.mocked(chmod).mockRejectedValueOnce(Object.assign(new Error('refused'), { code: 'EPERM' }))
  expect(await openFolder().open()).toEqual({
    outcome: 'failed',
    reason: 'The database could not be opened (EPERM)',
  })
  expect(await readdir(join(directory, 'data'))).toEqual(['database'])
  expect(await readdir(folder())).toEqual([])
})

test(
  'loses nothing when several programs save at once',
  async () => {
    const names = ['first', 'second', 'third', 'fourth']
    await Promise.all(names.map((name) => addMarksInOtherProgram(name, 5)))
    expect(await countMarks(openFolder())).toBe(20)
    expect(await readdir(join(directory, 'data'))).toEqual(['database'])
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test(
  'loses nothing when the address of the same folder is written in two ways',
  async () => {
    const address = pathToFileURL(folder()).href
    const spellings = [address, `${address}/`, address.replace('/data/', '/data/../data/./')]
    const databases = spellings.map((spelling) =>
      openDatabase(
        { outcome: 'chosen', kind: 'other-folder', address: spelling },
        { longestWaitForOthers: SHORT_WAIT_IN_MILLISECONDS },
      ),
    )
    const [first, ...others] = databases
    if (!first) throw new Error('No database')
    const opened = await first.open()
    if (opened.outcome === 'failed') throw new Error(opened.reason)
    expect(await readdir(join(directory, 'data'))).toEqual(['database', 'database.lock'])
    for (const other of others)
      expect(await other.open()).toMatchObject({ reason: expect.stringContaining('Another program is using') })
    await opened.release()
    for (const other of others) await addMark(other, `question ${others.indexOf(other)}`)
    expect(await countMarks(first)).toBe(2)
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test(
  'opens after a program stopped in the middle, also when many try at once',
  async () => {
    const { stdout: processId } = await runNode(process.execPath, ['--eval', PRINT_PROCESS_ID])
    await leaveLock(`${processId} some-lock`)
    await Promise.all(Array.from({ length: 5 }, (_, index) => addMark(openFolder(), `question ${index}`)))
    expect(await countMarks(openFolder())).toBe(5)
    expect(await readdir(join(directory, 'data'))).toEqual(['database'])
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test(
  'cleans up what killed programs left behind, and nothing else',
  async () => {
    const { stdout: endedProcessId } = await runNode(process.execPath, ['--eval', PRINT_PROCESS_ID])
    await mkdir(join(directory, 'data'))
    const leave = (name: string, text: string) => writeFile(join(directory, 'data', name), text)
    const fileOfEndedProgram = `database.lock.${randomUUID()}`
    const fileOfRunningProgram = `database.lock.${randomUUID()}`
    const fileNotWrittenYet = `database.lock.${randomUUID()}`
    await leave(fileOfEndedProgram, `${endedProcessId} ${randomUUID()}`)
    await leave(fileOfRunningProgram, `${process.pid} ${randomUUID()}`)
    await leave(fileNotWrittenYet, '')
    await leave('database.lock.notes', `${endedProcessId} ${randomUUID()}`)
    await addMark(openFolder(), 'first')
    expect((await readdir(join(directory, 'data'))).toSorted()).toEqual(
      ['database', 'database.lock.notes', fileOfRunningProgram, fileNotWrittenYet].toSorted(),
    )
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test(
  'opens after the computer stopped while a lock was written, which leaves it empty',
  async () => {
    await leaveLock('')
    await addMark(openFolder(), 'first')
    expect(await countMarks(openFolder())).toBe(1)
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test(
  'says so when another program keeps using the database, and leaves its lock alone',
  async () => {
    await leaveLock(`${process.ppid} some-lock`)
    const database = openDatabase(chooseFolder(), { longestWaitForOthers: SHORT_WAIT_IN_MILLISECONDS })
    expect(await database.open()).toEqual({
      outcome: 'failed',
      reason: expect.stringContaining('Another program is using the database'),
    })
    expect(await readdir(join(directory, 'data'))).toEqual(['database.lock'])
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test.each([
  ['a pipe', (path: string) => runNode('mkfifo', [path])],
  ['a link to nothing', (path: string) => symlink(join(directory, 'nothing'), path)],
  ['a folder', (path: string) => mkdir(path)],
])('says what is in the way when the name of the lock belongs to %s', async (_name, leave) => {
  await mkdir(join(directory, 'data'))
  await leave(`${folder()}.lock`)
  expect(await openFolder().open()).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('database.lock next to the folder of the database is not a file of this tool'),
  })
  expect(await readdir(join(directory, 'data'))).toEqual(['database.lock'])
})

test(
  'a pipe with the name of an old lock file does not stop the program',
  async () => {
    await mkdir(join(directory, 'data'))
    await runNode('mkfifo', [`${folder()}.lock.${randomUUID()}`])
    await addMark(openFolder(), 'first')
    expect(await countMarks(openFolder())).toBe(1)
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test(
  'somebody who starts at the moment when another one finishes still gets an open database',
  async () => {
    const database = openFolder()
    const first = await database.open()
    if (first.outcome === 'failed') throw new Error(first.reason)
    const finished = first.release()
    const second = addMark(database, 'second')
    await Promise.all([finished, second])
    expect(await countMarks(database)).toBe(1)
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test('a folder that cannot be used is a failure that names no path', async () => {
  await writeFile(join(directory, 'data'), '')
  const opened = await openFolder().open()
  expect(opened).toMatchObject({ outcome: 'failed', reason: expect.stringContaining('could not be opened') })
  expect(JSON.stringify(opened)).not.toContain(directory)
})

test('a server that does not answer is a failure without its address or password', async () => {
  const database = openDatabase({
    outcome: 'chosen',
    kind: 'postgres',
    address: 'postgres://mia:some-password@127.0.0.1:9/requests',
  })
  const opened = await database.open()
  expect(opened).toEqual({ outcome: 'failed', reason: 'The database could not be opened (ECONNREFUSED)' })
  await database.close()
})
