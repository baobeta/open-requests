import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { expect, test } from 'vite-plus/test'
import { USES_INVENTED_GOOGLE } from '@open-requests/core/inventedGoogle'
import { startFakePostgres } from '@open-requests/store/fakePostgres'
import { listKnownMigrations } from '@open-requests/store/migrate'

const LONGEST_TEST_IN_MILLISECONDS = 30_000
const LONGEST_RUN_IN_MILLISECONDS = 20_000
const LONGEST_STOP_IN_MILLISECONDS = 5_000
const PATIENCE_OF_DOCKER_IN_MILLISECONDS = 10_000
const TIME_LIMIT = { timeout: LONGEST_RUN_IN_MILLISECONDS, killSignal: 'SIGKILL' } as const
const SETTINGS = {
  GOOGLE_CLIENT_ID: 'some-id',
  GOOGLE_CLIENT_SECRET: 'some-secret',
  PUBLIC_ADDRESS: '',
  TOKEN_KEY: Buffer.alloc(32, 1).toString('base64'),
  TOKEN_KEY_BEFORE: '',
  SIGN_IN_ADDRESSES: 'mia@firm.example',
  GMAIL_LABEL: 'Clients',
  FIRM_DOMAIN: '',
  CHECK_EVERY_MINUTES: '',
  FINDER: 'claude-haiku-5-5',
  AI_LIMIT_PER_PERSON_AND_DAY: '',
  AI_LIMIT_PER_DAY: '',
  ANTHROPIC_API_KEY: '',
  ANTHROPIC_AUTH_TOKEN: '',
  ANTHROPIC_LOG: '',
  KEEP_EMAILS_DAYS: '',
  INVENTED_GOOGLE_ADDRESS: '',
  TOKEN_KEY_FILE: '',
  TOKEN_KEY_BEFORE_FILE: '',
  GOOGLE_CLIENT_SECRET_FILE: '',
  DATABASE_URL_FILE: '',
  DATABASE_URL: 'postgres://some-user:some-password@127.0.0.1:1/nowhere',
}
const COMMAND = ['src/workerCommand.ts']
const SECRETS = /some-secret|some-password|some-user|mia@/

const chooseEnvironment = (change: Partial<typeof SETTINGS> = {}) => ({ ...process.env, ...SETTINGS, ...change })

test.each([
  ['a database in a folder', { DATABASE_URL: 'file:///nowhere/database' }, 'needs a Postgres server'],
  ['no database', { DATABASE_URL: '' }, 'needs a Postgres server'],
  ['a missing setting', { GMAIL_LABEL: '' }, 'GMAIL_LABEL is missing'],
  ['a wrong key', { TOKEN_KEY: 'some-secret-key' }, 'TOKEN_KEY must be 32 random bytes'],
  ['a key file that is not there', { TOKEN_KEY: '', TOKEN_KEY_FILE: '/nowhere/some-secret' }, '(ENOENT)'],
  [
    'an address of the database in a file that is not there',
    { DATABASE_URL: '', DATABASE_URL_FILE: '/nowhere/some-secret' },
    'The file in DATABASE_URL_FILE cannot be read (ENOENT)',
  ],
])(
  'the worker does not start with %s, and says why in one line',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  (_name, change, words) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, COMMAND, {
      ...TIME_LIMIT,
      encoding: 'utf8',
      env: chooseEnvironment(change),
    })
    expect(status).toBe(1)
    expect(stdout).toBe('')
    expect(stderr).toContain(words)
    expect(stderr.trim().split('\n')).toHaveLength(1)
    expect(stderr).not.toMatch(SECRETS)
  },
)

test.each([
  ['behind', 0, /^The database is behind this program by \d+ migrations\.[^\n]+vp run migrate[^\n]+\n$/],
  ['ahead', Number.MAX_SAFE_INTEGER, /^The database is newer than this program\.[^\n]+\n$/],
])(
  'the worker does not start on a database that is %s, and says what helps',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async (_state, lastMigration, words) => {
    const server = await startFakePostgres({ lastMigration })
    const worker = spawn(process.execPath, COMMAND, {
      ...TIME_LIMIT,
      env: chooseEnvironment({ DATABASE_URL: server.address }),
    })
    let complained = ''
    worker.stderr.on('data', (text: Buffer) => (complained += text.toString()))
    const [exitCode] = await once(worker, 'close')
    server.close()
    expect(exitCode).toBe(1)
    expect(complained).toMatch(words)
  },
)

test('the worker of a trial says that its Google is invented', { timeout: LONGEST_TEST_IN_MILLISECONDS }, async () => {
  const worker = spawn(process.execPath, COMMAND, {
    ...TIME_LIMIT,
    env: chooseEnvironment({ INVENTED_GOOGLE_ADDRESS: 'http://invented-google.localhost:8090' }),
  })
  let printed = ''
  worker.stderr.on('data', (text: Buffer) => (printed += text.toString()))
  await expect.poll(() => printed, { timeout: LONGEST_RUN_IN_MILLISECONDS }).toContain(USES_INVENTED_GOOGLE)
  worker.kill('SIGTERM')
  await once(worker, 'exit')
})

test.each(['SIGINT', 'SIGTERM'] as const)(
  'the worker goes on without a database, tells no secret, and ends soon after %s',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async (signal) => {
    const worker = spawn(process.execPath, COMMAND, { ...TIME_LIMIT, env: chooseEnvironment() })
    let printed = ''
    let logged = ''
    worker.stdout.on('data', (text: Buffer) => {
      printed += text.toString()
      logged += text.toString()
    })
    worker.stderr.on('data', (text: Buffer) => (printed += text.toString()))
    await expect.poll(() => printed, { timeout: LONGEST_TEST_IN_MILLISECONDS / 2 }).toContain('ECONNREFUSED')
    expect(worker.exitCode).toBeNull()
    const askedAt = performance.now()
    worker.kill(signal)
    const [exitCode] = await once(worker, 'exit')
    expect(performance.now() - askedAt).toBeLessThan(LONGEST_STOP_IN_MILLISECONDS)
    expect(exitCode).toBe(0)
    expect(printed).toContain('The worker checks the emails')
    const entries = logged
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    expect(entries).toContainEqual(expect.objectContaining({ level: 'error', event: 'report' }))
    expect(printed).not.toMatch(SECRETS)
  },
)

test(
  'the worker ends before a container is killed, also when its database does not answer any more',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async () => {
    const isAsked = Promise.withResolvers<void>()
    const server = await startFakePostgres({
      lastMigration: Math.max(...listKnownMigrations()),
      isSilentAt: (text) => {
        const isAboutJobs = text.includes('"job"')
        if (isAboutJobs) isAsked.resolve()
        return isAboutJobs
      },
    })
    const worker = spawn(process.execPath, COMMAND, {
      ...TIME_LIMIT,
      env: chooseEnvironment({ DATABASE_URL: server.address }),
    })
    await isAsked.promise
    const askedAt = performance.now()
    worker.kill('SIGTERM')
    await once(worker, 'exit')
    server.close()
    expect(performance.now() - askedAt).toBeLessThan(PATIENCE_OF_DOCKER_IN_MILLISECONDS)
  },
)
