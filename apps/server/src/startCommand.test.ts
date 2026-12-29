import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vite-plus/test'
import { USES_INVENTED_GOOGLE } from '@open-requests/core/inventedGoogle'
import { SIGN_IN_PATH } from '@open-requests/core/localServer'
import { CHECKS_NEED_WORKER } from '@open-requests/core/mailboxCheck'
import { startFakeClaude } from '@open-requests/mailbox/fakeClaude'
import { startFakePostgres } from '@open-requests/store/fakePostgres'
import { findFreePort } from './testPorts.ts'

const LONGEST_TEST_IN_MILLISECONDS = 30_000
const LONGEST_RUN_IN_MILLISECONDS = 20_000
const LONGEST_STOP_IN_MILLISECONDS = 6_000
const NO_DATABASE = 'file:///nowhere/database'
const NOBODY_LISTENS_HERE = 'http://127.0.0.1:9'
const NO_SETTINGS = {
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
  PUBLIC_ADDRESS: '',
  TOKEN_KEY: '',
  TOKEN_KEY_BEFORE: '',
  TOKEN_KEY_FILE: '',
  TOKEN_KEY_BEFORE_FILE: '',
  GOOGLE_CLIENT_SECRET_FILE: '',
  ANTHROPIC_API_KEY_FILE: '',
  DATABASE_URL_FILE: '',
  LISTEN_ADDRESS: '',
  INVENTED_GOOGLE_ADDRESS: '',
  TRUSTED_PROXY: '',
  CHECK_EVERY_MINUTES: '',
  KEEP_EMAILS_DAYS: '',
  SIGN_IN_ADDRESSES: '',
  GMAIL_LABEL: '',
  FIRM_DOMAIN: '',
  FINDER: '',
  AI_LIMIT_PER_PERSON_AND_DAY: '',
  AI_LIMIT_PER_DAY: '',
  ANTHROPIC_API_KEY: '',
  ANTHROPIC_AUTH_TOKEN: '',
  ANTHROPIC_PROFILE: '',
  ANTHROPIC_LOG: '',
  ANTHROPIC_BASE_URL: NOBODY_LISTENS_HERE,
}

let folderWithoutLogin: string
beforeAll(async () => {
  folderWithoutLogin = await mkdtemp(join(tmpdir(), 'open-requests-no-login-'))
})
afterAll(() => rm(folderWithoutLogin, { recursive: true }))

const chooseEnvironment = (settings: Record<string, string>) => ({
  ...process.env,
  ...NO_SETTINGS,
  ANTHROPIC_CONFIG_DIR: folderWithoutLogin,
  ...settings,
})

const start = (args: string[], settings: Record<string, string> = {}) =>
  spawnSync(process.execPath, ['src/startCommand.ts', ...args], {
    encoding: 'utf8',
    timeout: LONGEST_RUN_IN_MILLISECONDS,
    killSignal: 'SIGKILL',
    env: chooseEnvironment({ DATABASE_URL: NO_DATABASE, ...settings }),
  })

const expectOneLine = ({ status, stdout, stderr }: ReturnType<typeof start>, words: string) => {
  expect(status).toBe(1)
  expect(stdout).toBe('')
  expect(stderr).toContain(words)
  expect(stderr.trim().split('\n')).toHaveLength(1)
}

test('the fetched emails of earlier versions are unknown', () => {
  expectOneLine(start(['--mailbox', 'fetched']), 'Unknown mailbox: fetched')
})

test(
  'the way with a sign-in names missing and wrong settings, never repeats a secret, and starts nothing',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  () => {
    expectOneLine(
      start(['--mailbox', 'gmail']),
      'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TOKEN_KEY, SIGN_IN_ADDRESSES and GMAIL_LABEL are missing',
    )
    const answer = start(['--mailbox', 'gmail'], {
      GOOGLE_CLIENT_ID: 'some-id',
      GOOGLE_CLIENT_SECRET: 'some-secret',
      TOKEN_KEY: 'some-short-key',
      SIGN_IN_ADDRESSES: 'mia@firm.example',
      GMAIL_LABEL: 'Clients',
    })
    expectOneLine(answer, 'TOKEN_KEY must be 32 random bytes')
    expect(answer.stderr).not.toMatch(/some-short-key|some-secret|mia@/)
  },
)

const INVENTED_SETTINGS = {
  GOOGLE_CLIENT_ID: 'some-id',
  GOOGLE_CLIENT_SECRET: 'some-secret',
  TOKEN_KEY: Buffer.alloc(32, 1).toString('base64'),
  SIGN_IN_ADDRESSES: 'mia@firm.example',
  GMAIL_LABEL: 'Clients',
}
const PAID_FINDER = { FINDER: 'claude-haiku-5-5', AI_LIMIT_PER_PERSON_AND_DAY: '1', AI_LIMIT_PER_DAY: '1' }

test(
  'a paid finder without a key for Claude is refused before anything starts',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  () => {
    const answer = start(['--mailbox', 'gmail'], { ...INVENTED_SETTINGS, ...PAID_FINDER })
    expectOneLine(answer, 'A Claude model in FINDER needs ANTHROPIC_API_KEY')
  },
)

test(
  'secrets in files that are not there are all named at once, without a path',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  () => {
    const answer = start(['--mailbox', 'gmail'], {
      ...INVENTED_SETTINGS,
      ...PAID_FINDER,
      GOOGLE_CLIENT_SECRET: '',
      GOOGLE_CLIENT_SECRET_FILE: '/nowhere/some-secret',
      ANTHROPIC_API_KEY_FILE: '/nowhere/some-secret',
      DATABASE_URL: '',
      DATABASE_URL_FILE: '/nowhere/some-secret',
    })
    for (const name of ['GOOGLE_CLIENT_SECRET_FILE', 'ANTHROPIC_API_KEY_FILE', 'DATABASE_URL_FILE'])
      expectOneLine(answer, `The file in ${name} cannot be read (ENOENT)`)
    expect(answer.stderr).not.toMatch(/some-secret|is missing|is not set/)
  },
)

test(
  'the page in a container does not start without a Postgres server',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  () => {
    const answer = start(['--mailbox', 'gmail', '--needs-server'], { ...INVENTED_SETTINGS, DATABASE_URL: '' })
    expectOneLine(answer, 'needs a Postgres server in DATABASE_URL')
  },
)

const NO_SERVER_ANSWERS_HERE = 'postgres://some-user:some-password@127.0.0.1:1/nowhere'

describe('the real command with a sign-in', { timeout: LONGEST_TEST_IN_MILLISECONDS }, () => {
  let folder: string
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'open-requests-start-'))
    await writeFile(join(folder, 'index.html'), '<h1>Page</h1>')
  })
  afterEach(() => rm(folder, { recursive: true }))

  const startReal = (
    address: string,
    port: number,
    mailbox: string,
    change: Record<string, string> = {},
    finder = 'rules',
  ) => {
    const code = `import { startPage } from './src/startPage.ts'; await startPage(${JSON.stringify(folder)})`
    const options = ['--mailbox', mailbox, '--finder', finder, '--port', String(port)]
    return spawn(process.execPath, ['--input-type=module', '--eval', code, '--', ...options], {
      env: chooseEnvironment({ ...INVENTED_SETTINGS, FINDER: PAID_FINDER.FINDER, DATABASE_URL: address, ...change }),
      timeout: LONGEST_RUN_IN_MILLISECONDS,
      killSignal: 'SIGKILL',
    })
  }

  const runUntilStopped = async (address: string, signal: 'SIGINT' | 'SIGTERM', mailbox = 'gmail') => {
    const port = await findFreePort()
    const program = startReal(address, port, mailbox)
    let printed = ''
    let logged = ''
    program.stdout.on('data', (text: Buffer) => (logged += text.toString()))
    program.stderr.on('data', (text: Buffer) => (printed += text.toString()))
    await expect.poll(() => printed, { timeout: LONGEST_RUN_IN_MILLISECONDS }).toMatch(/The emails|Checking \d+/)
    const page = await fetch(`http://127.0.0.1:${port}/`)
    const idleConnection = connect(port, '127.0.0.1')
    await once(idleConnection, 'connect')
    const askedAt = performance.now()
    program.kill(signal)
    const [exitCode] = await once(program, 'close')
    expect(performance.now() - askedAt).toBeLessThan(LONGEST_STOP_IN_MILLISECONDS)
    idleConnection.destroy()
    const entries = logged
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    expect(entries).toContainEqual(expect.objectContaining({ event: 'request', route: '/*', status: 200 }))
    printed += logged
    return { printed, exitCode, page: await page.text() }
  }

  const BEHIND = /^The database is behind this program by \d+ migrations\.[^\n]+vp run migrate[^\n]+\n$/
  const AHEAD = /^The database is newer than this program\.[^\n]+\n$/

  test.each([
    ['behind', 'gmail', 0, BEHIND],
    ['behind', 'invented', 0, BEHIND],
    ['ahead', 'gmail', Number.MAX_SAFE_INTEGER, AHEAD],
  ])('does not start on a database that is %s (%s)', async (_state, mailbox, lastMigration, words) => {
    const server = await startFakePostgres({ lastMigration })
    const program = startReal(server.address, await findFreePort(), mailbox)
    let printed = ''
    let complained = ''
    program.stdout.on('data', (text: Buffer) => (printed += text.toString()))
    program.stderr.on('data', (text: Buffer) => (complained += text.toString()))
    const [exitCode] = await once(program, 'close')
    server.close()
    expect({ exitCode, printed }).toEqual({ exitCode: 1, printed: '' })
    expect(complained).toMatch(words)
  })

  test('gives the key in a file to the library of Claude', async () => {
    const claude = await startFakeClaude()
    const keyFile = join(folder, 'key-of-claude')
    await writeFile(keyFile, 'invented-key-in-a-file\n')
    const database = pathToFileURL(join(folder, 'database')).href
    const settings = { ...claude.environment, ANTHROPIC_API_KEY: '', ANTHROPIC_API_KEY_FILE: keyFile }
    const program = startReal(database, await findFreePort(), 'invented', settings, PAID_FINDER.FINDER)
    try {
      await expect.poll(claude.readLastKey, { timeout: LONGEST_RUN_IN_MILLISECONDS }).toBe('invented-key-in-a-file')
    } finally {
      program.kill('SIGTERM')
      await once(program, 'close')
      await claude.close()
    }
  })

  test('checks the emails itself with a database in a folder, uses the free finder that was asked for, and ends', async () => {
    const run = await runUntilStopped(pathToFileURL(join(folder, 'database')).href, 'SIGINT')
    expect(run).toMatchObject({ exitCode: 0, page: '<h1>Page</h1>' })
    expect(run.printed).toContain('checked with the word rules')
    expect(run.printed).not.toContain(CHECKS_NEED_WORKER)
    expect(run.printed).not.toMatch(/Claude|some-secret|mia@/)
  })

  test('sends a person to the invented Google of a trial, and says that nothing is real', async () => {
    const port = await findFreePort()
    const inventedGoogle = 'http://invented-google.localhost:8090'
    const database = pathToFileURL(join(folder, 'database')).href
    const program = startReal(database, port, 'gmail', { INVENTED_GOOGLE_ADDRESS: inventedGoogle })
    let printed = ''
    program.stderr.on('data', (text: Buffer) => (printed += text.toString()))
    await expect.poll(() => printed, { timeout: LONGEST_RUN_IN_MILLISECONDS }).toContain(USES_INVENTED_GOOGLE)
    const answer = await fetch(`http://127.0.0.1:${port}${SIGN_IN_PATH}`, { redirect: 'manual' })
    program.kill('SIGTERM')
    await once(program, 'close')
    expect(answer.headers.get('location')).toContain(`${inventedGoogle}/permission?`)
  })

  test('ends soon with the invented emails too', async () => {
    const run = await runUntilStopped(pathToFileURL(join(folder, 'database')).href, 'SIGTERM', 'invented')
    expect(run).toMatchObject({ exitCode: 0, page: '<h1>Page</h1>' })
  })

  test('says with a Postgres server that a worker is needed, and ends', async () => {
    const run = await runUntilStopped(NO_SERVER_ANSWERS_HERE, 'SIGTERM')
    expect(run).toMatchObject({ exitCode: 0, page: '<h1>Page</h1>' })
    expect(run.printed).toContain(CHECKS_NEED_WORKER)
    expect(run.printed).not.toMatch(/Claude|some-secret|some-password|mia@/)
  })
})

const IMPORTED_PATH = /(?:from|import)\s*\(?\s*'([^']+)'/g
const OWN_PACKAGE = /^@open-requests\/(\w+)\/(\w+)$/

const resolveOwnFile = (path: string, importer: URL): URL | null => {
  const [, packageName, fileName] = OWN_PACKAGE.exec(path) ?? []
  if (fileName) return new URL(`../../../packages/${packageName}/src/${fileName}.ts`, import.meta.url)
  return path.startsWith('.') ? new URL(path, importer) : null
}

const listFilesBehind = (file: URL, known = new Set<string>()): Set<string> => {
  if (known.has(file.href)) return known
  known.add(file.href)
  for (const [, path = ''] of readFileSync(fileURLToPath(file), 'utf8').matchAll(IMPORTED_PATH)) {
    const imported = resolveOwnFile(path, file)
    if (imported) listFilesBehind(imported, known)
  }
  return known
}

test('the invented Google itself is a part of the trials, and never of vp run start', () => {
  const nameFilesBehind = (name: string) =>
    [...listFilesBehind(new URL(name, import.meta.url))].map((address) => address.split('/').at(-1))
  expect(nameFilesBehind('./startCommand.ts')).toContain('googleClient.ts')
  expect(nameFilesBehind('./startCommand.ts').filter((name) => /fake|trial/i.test(name ?? ''))).toEqual([])
  expect(nameFilesBehind('./signInTrialCommand.ts')).toContain('fakeGoogle.ts')
  expect(nameFilesBehind('./trialGoogleCommand.ts')).toContain('fakeGoogle.ts')
})
