import { resolve } from 'node:path'
import { expect, test } from 'vite-plus/test'
import { build, isFileLoadingAllowed, resolveConfig, type Rolldown } from 'vite'
import { LAST_FETCH_FILE, THREADS_FILE, TOKEN_FILE } from '@open-requests/files/mailFiles'
import { DATABASE_FOLDER } from '@open-requests/store/openDatabase'

const LONGEST_BUILD = 30_000

const buildInMemory = async (): Promise<Rolldown.RolldownOutput> => {
  const result = await build({ configFile: 'vite.config.ts', logLevel: 'silent', build: { write: false } })
  if ('output' in result) return result
  throw new Error('The page was not built once')
}

test(
  'the page is one script, so an open page still works after a new build',
  async () => {
    const { output } = await buildInMemory()
    const scripts = output.filter(({ type }) => type === 'chunk').map(({ name }) => name)
    expect(scripts).toEqual(['index'])
  },
  LONGEST_BUILD,
)

test('the page with hot reload does not hand out the database, the fetched emails or the Gmail sign-in', async () => {
  const config = await resolveConfig({ configFile: 'vite.config.ts', logLevel: 'silent' }, 'serve')
  const { client } = config.environments
  if (!client) throw new Error('The page has no settings')
  const isHandedOut = (path: string): boolean => isFileLoadingAllowed(Object.assign({}, config, client), path)
  expect(isHandedOut(resolve('src/main.ts'))).toBe(true)
  expect(isHandedOut(resolve('../../packages/core/src/mail.ts'))).toBe(true)
  expect(
    [TOKEN_FILE, LAST_FETCH_FILE, THREADS_FILE, resolve(DATABASE_FOLDER, 'PG_VERSION')].filter(isHandedOut),
  ).toEqual([])
})
