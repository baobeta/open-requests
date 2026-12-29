import { randomUUID } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm, stat, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vite-plus/test'
import { findNewestBackup, type BackupRecord } from '@open-requests/core/backups'
import { migratePostgres } from '@open-requests/store/openDatabase'
import { askDocker, removeContainer } from './docker.ts'
import { runProgram } from './runProgram.ts'
import { startTemporaryPostgres } from './temporaryPostgres.ts'

const CONTAINER = `open-requests-backup-test-${randomUUID()}`
const RIGHTS = 0o777
const ROW_COUNT = 20_000
const SMALL_PART_IN_BYTES = 2_000
const WRITE_WITHOUT_A_PAUSE = `DO $$ BEGIN
  WHILE NOT EXISTS (SELECT FROM end_of_writing) LOOP
    INSERT INTO note (text) VALUES ('new');
    COMMIT;
  END LOOP;
END $$`

let address: string
let folder: string

const askDatabase = (question: string): Promise<string> =>
  askDocker(['exec', CONTAINER, 'psql', '--username=postgres', '--tuples-only', '--no-align', '--command', question])

const run = (command: string, settings: Record<string, string> = {}) =>
  runProgram(process.execPath, [`src/${command}.ts`], {
    environment: {
      ...process.env,
      DATABASE_URL: '',
      DATABASE_URL_FILE: '',
      DATABASE_CONTAINER: '',
      BACKUP_FOLDER: folder,
      ...settings,
    },
  })

const readNewest = async (): Promise<string> => join(folder, findNewestBackup(await readdir(folder)) ?? 'none')

beforeAll(async () => {
  const started = await startTemporaryPostgres(CONTAINER, new AbortController().signal)
  address = started.address
  const migrated = await migratePostgres(address)
  if (migrated.outcome === 'failed') throw new Error(migrated.reason)
  await askDatabase('CREATE TABLE note (id serial PRIMARY KEY, text text NOT NULL)')
  await askDatabase(`INSERT INTO note (text) SELECT md5(number::text) FROM generate_series(1, ${ROW_COUNT}) AS number`)
})

afterAll(() => removeContainer(CONTAINER))

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'open-requests-backup-test-'))
})

afterEach(() => rm(folder, { recursive: true }))

test.each<[string, () => Record<string, string>]>([
  ['behind an address', () => ({ DATABASE_URL: address })],
  ['in a container', () => ({ DATABASE_CONTAINER: CONTAINER })],
])('a database %s comes back from its backup, and only the owner can read the files', async (_name, settings) => {
  const made = await run('backupCommand', settings())
  expect(made).toMatchObject({ exitCode: 0, complaints: '' })
  expect(made.output).not.toContain(new URL(address).password)
  const files = await readdir(folder)
  expect(files).toHaveLength(2)
  for (const file of files) expect((await stat(join(folder, file))).mode & RIGHTS).toBe(0o600)
  expect(JSON.parse(await readFile(`${await readNewest()}.json`, 'utf8'))).toMatchObject({
    rowCounts: { 'public.thread': 0 },
  })
  const checked = await run('backupCheckCommand')
  expect(checked).toMatchObject({ exitCode: 0, complaints: '' })
  expect(checked.output).toContain('can be restored')
})

test.each<[string, () => Record<string, string>]>([
  ['behind an address', () => ({ DATABASE_URL: address })],
  ['in a container', () => ({ DATABASE_CONTAINER: CONTAINER })],
])('sessions that came back with a backup do not count any more in a database %s', async (_name, settings) => {
  await askDatabase('CREATE TABLE IF NOT EXISTS sign_in_attempt (id integer)')
  await askDatabase('INSERT INTO sign_in_attempt VALUES (1)')
  await askDatabase("INSERT INTO person VALUES ('mia', 'some-subject', 'mia@firm.example', now(), now())")
  await askDatabase("INSERT INTO session VALUES ('some-hash', 'mia', now(), now())")
  const ended = await run('afterRestoreCommand', settings())
  const [sessions, attempts, people] = await Promise.all(
    ['session', 'sign_in_attempt', 'person'].map((table) => askDatabase(`SELECT count(*) FROM ${table}`)),
  )
  await askDatabase('DROP TABLE sign_in_attempt')
  await askDatabase('DELETE FROM person')
  expect(ended).toMatchObject({ exitCode: 0, complaints: '' })
  expect(ended.output).toContain('1 session that came back with the backup was ended')
  expect({ sessions, attempts, people }).toEqual({ sessions: '0', attempts: '0', people: '1' })
  expect(await run('afterRestoreCommand', settings())).toMatchObject({ exitCode: 0, complaints: '' })
})

test('a backup is of one moment, also while the tool goes on writing', async () => {
  await askDatabase('CREATE TABLE end_of_writing (id integer)')
  const writer = askDatabase(WRITE_WITHOUT_A_PAUSE)
  const before = Number(await askDatabase('SELECT count(*) FROM note'))
  const made = await run('backupCommand', { DATABASE_CONTAINER: CONTAINER })
  await askDatabase('INSERT INTO end_of_writing VALUES (1)')
  await writer
  expect(Number(await askDatabase('SELECT count(*) FROM note'))).toBeGreaterThan(before)
  expect(made).toMatchObject({ exitCode: 0 })
  expect(await run('backupCheckCommand')).toMatchObject({ exitCode: 0, complaints: '' })
})

test('one changed bit in the descriptions of a backup is noticed', async () => {
  await run('backupCommand', { DATABASE_CONTAINER: CONTAINER })
  const file = `${await readNewest()}.dump`
  const dump = await readFile(file)
  const place = dump.indexOf('CREATE TABLE public.note')
  expect(place).toBeGreaterThan(0)
  dump.writeUInt8(dump.readUInt8(place) ^ 1, place)
  await writeFile(file, dump)
  expect(await run('backupCheckCommand')).toMatchObject({
    exitCode: 1,
    complaints: expect.stringContaining('is not as it was written'),
  })
})

test('a warning of Postgres is shown, and the backup is made', async () => {
  await askDatabase("UPDATE pg_database SET datcollversion = '1' WHERE datname = 'postgres'")
  const made = await run('backupCommand', { DATABASE_CONTAINER: CONTAINER })
  await askDatabase('ALTER DATABASE postgres REFRESH COLLATION VERSION')
  expect(made).toMatchObject({ exitCode: 0, complaints: expect.stringContaining('collation version') })
  expect(await run('backupCheckCommand')).toMatchObject({ exitCode: 0, complaints: '' })
})

test('a damaged backup is noticed', async () => {
  await run('backupCommand', { DATABASE_CONTAINER: CONTAINER })
  await truncate(`${await readNewest()}.dump`, SMALL_PART_IN_BYTES)
  const checked = await run('backupCheckCommand')
  expect(checked).toMatchObject({ exitCode: 1, output: '' })
  expect(checked.complaints).toContain('is not as it was written')
})

test('a backup that holds fewer rows than it should is noticed, and the table is named', async () => {
  await run('backupCommand', { DATABASE_CONTAINER: CONTAINER })
  const file = `${await readNewest()}.json`
  const record = JSON.parse(await readFile(file, 'utf8')) as BackupRecord
  const rowCounts = { ...record.rowCounts, 'public.note': (record.rowCounts['public.note'] ?? 0) + 1 }
  await writeFile(file, JSON.stringify({ ...record, rowCounts }))
  const checked = await run('backupCheckCommand')
  expect(checked).toMatchObject({ exitCode: 1, output: '' })
  expect(checked.complaints).toContain('public.note had')
})

test('a backup that fails leaves no file and tells no password', async () => {
  const wrong = new URL(address)
  wrong.password = 'some-secret'
  const made = await run('backupCommand', { DATABASE_URL: wrong.href })
  expect(made).toMatchObject({ exitCode: 1, output: '' })
  expect(made.complaints).toContain('The backup was not made')
  expect(made.complaints).not.toContain('some-secret')
  expect(await readdir(folder)).toEqual([])
  expect((await run('backupCheckCommand')).complaints).toContain('There is no complete backup')
})

test('nothing of the commands stays in Docker', async () => {
  const names = await askDocker(['ps', '--all', '--format', '{{.Names}}'])
  const commands = names.split('\n').filter((name) => /^open-requests-backup-(?!test-)/.test(name))
  expect(commands).toEqual([])
})
