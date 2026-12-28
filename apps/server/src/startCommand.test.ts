import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vite-plus/test'

const LONGEST_TEST_IN_MILLISECONDS = 30_000
const NO_DATABASE = 'file:///nowhere/database'
const NO_SETTINGS = {
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
  PUBLIC_ADDRESS: '',
  TOKEN_KEY: '',
  TOKEN_KEY_BEFORE: '',
  SIGN_IN_ADDRESSES: '',
  GMAIL_LABEL: '',
  FIRM_DOMAIN: '',
}

const start = (args: string[], settings: Record<string, string> = {}) =>
  spawnSync(process.execPath, ['src/startCommand.ts', ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...NO_SETTINGS, DATABASE_URL: NO_DATABASE, ...settings },
  })

const expectOneLine = ({ status, stdout, stderr }: ReturnType<typeof start>, words: string) => {
  expect(status).toBe(1)
  expect(stdout).toBe('')
  expect(stderr).toContain(words)
  expect(stderr.trim().split('\n')).toHaveLength(1)
}

test('fetched emails with the prepared finder end startCommand with one line', () => {
  expectOneLine(start(['--mailbox', 'fetched', '--finder', 'prepared']), 'only knows the invented emails')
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

test('the invented Google can only be reached from the trial, and never from vp run start', () => {
  const nameFilesBehind = (name: string) =>
    [...listFilesBehind(new URL(name, import.meta.url))].map((address) => address.split('/').at(-1))
  expect(nameFilesBehind('./startCommand.ts')).toContain('googleClient.ts')
  expect(nameFilesBehind('./startCommand.ts').filter((name) => /fake|trial/i.test(name ?? ''))).toEqual([])
  expect(nameFilesBehind('./signInTrialCommand.ts')).toContain('fakeGoogle.ts')
})
