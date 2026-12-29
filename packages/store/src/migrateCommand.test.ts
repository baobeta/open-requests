import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { access, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vite-plus/test'
import { startFakePostgres } from './fakePostgres.ts'
import { listKnownMigrations } from './migrate.ts'

const LONGEST_TEST_IN_MILLISECONDS = 30_000
const LONGEST_RUN_IN_MILLISECONDS = 20_000

const migrate = async (address: string, options: string[] = []) => {
  const program = spawn(process.execPath, ['src/migrateCommand.ts', ...options], {
    timeout: LONGEST_RUN_IN_MILLISECONDS,
    killSignal: 'SIGKILL',
    env: { ...process.env, DATABASE_URL: address },
  })
  let printed = ''
  let complained = ''
  program.stdout.on('data', (text: Buffer) => (printed += text.toString()))
  program.stderr.on('data', (text: Buffer) => (complained += text.toString()))
  const [exitCode] = await once(program, 'close')
  return { exitCode, printed: printed.trim(), complained: complained.trim() }
}

test('a Postgres server that is up to date stays as it is', { timeout: LONGEST_TEST_IN_MILLISECONDS }, async () => {
  const server = await startFakePostgres({ lastMigration: Math.max(...listKnownMigrations()) })
  const run = await migrate(server.address)
  server.close()
  expect(run).toEqual({ exitCode: 0, printed: 'The database was up to date already', complained: '' })
})

test(
  'two migrations take turns, because each looks at the database only while it holds the lock',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async () => {
    const asked: string[] = []
    const server = await startFakePostgres({
      lastMigration: Math.max(...listKnownMigrations()),
      losesConnectionAt: (text) => {
        asked.push(text)
        return false
      },
    })
    await migrate(server.address)
    server.close()
    expect(asked).toEqual([
      expect.stringContaining('select pg_advisory_lock('),
      expect.stringContaining('__drizzle_migrations'),
      expect.stringContaining('select pg_advisory_unlock('),
    ])
  },
)

test('a server that is newer than the program is refused', { timeout: LONGEST_TEST_IN_MILLISECONDS }, async () => {
  const server = await startFakePostgres({ lastMigration: Math.max(...listKnownMigrations()) + 1 })
  const run = await migrate(server.address)
  server.close()
  expect(run).toMatchObject({ exitCode: 1, printed: '' })
  expect(run.complained).toMatch(/^The database is newer than this program[^\n]+$/)
})

test(
  'a server that does not answer is named in one line without its password',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async () => {
    const run = await migrate('postgres://some-user:some-password@127.0.0.1:1/nowhere')
    expect(run).toMatchObject({ exitCode: 1, printed: '' })
    expect(run.complained).toMatch(/^The database could not be migrated \(ECONNREFUSED\)[^\n]+$/)
    expect(run.complained).not.toMatch(/some-user|some-password/)
  },
)

test('a wrong address is refused without repeating it', { timeout: LONGEST_TEST_IN_MILLISECONDS }, async () => {
  const run = await migrate('some-secret')
  expect(run).toMatchObject({ exitCode: 1, printed: '' })
  expect(run.complained).toContain('DATABASE_URL')
  expect(run.complained).not.toContain('some-secret')
})

test(
  'a database in a folder needs no command, and none is created',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async () => {
    const folder = await mkdtemp(join(tmpdir(), 'open-requests-migrate-'))
    const run = await migrate(pathToFileURL(join(folder, 'database')).href)
    await expect(access(join(folder, 'database'))).rejects.toThrow('ENOENT')
    await rm(folder, { recursive: true })
    expect(run).toMatchObject({ exitCode: 0, complained: '' })
    expect(run.printed).toContain('updates itself')
  },
)

test(
  'in a container a missing Postgres server is an error, and not a reason to do nothing',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async () => {
    const run = await migrate('', ['--needs-server'])
    expect(run).toMatchObject({ exitCode: 1, printed: '' })
    expect(run.complained).toContain('needs a Postgres server in DATABASE_URL')
  },
)
