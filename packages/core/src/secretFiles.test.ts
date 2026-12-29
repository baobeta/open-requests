import { describe, expect, test } from 'vite-plus/test'
import { fillInSecrets, SECRETS, type SecretFiles } from './secretFiles.ts'

const VALUE = 'marked-secret'
const OTHER_VALUE = 'other-marked-secret'
const PATH = '/run/secrets/marked-path'

const read = (text: string) => ({ outcome: 'read', text }) as const
const texts = ({ problems }: ReturnType<typeof fillInSecrets>) => problems.map(({ text }) => text)

test('settings without a file stay as they are', () => {
  const environment = { GOOGLE_CLIENT_SECRET: VALUE, GMAIL_LABEL: 'Clients', DATABASE_URL_FILE: '  ' }
  expect(fillInSecrets(environment, {})).toEqual({ environment, problems: [] })
})

describe.each(SECRETS)('%s', (name) => {
  const environment = { [`${name}_FILE`]: PATH }

  test('can come from a file, without the line break at its end', () => {
    expect(fillInSecrets(environment, { [name]: read(`${VALUE}\n`) })).toEqual({
      environment: { ...environment, [name]: VALUE },
      problems: [],
    })
  })

  test('cannot be set beside its file, because nobody could know which one is used', () => {
    const filled = fillInSecrets({ ...environment, [name]: OTHER_VALUE }, { [name]: read(VALUE) })
    expect(filled.problems).toEqual([{ secret: name, text: `Only one of ${name} and ${name}_FILE can be set` }])
  })

  test.each<[string, SecretFiles, string]>([
    ['cannot be read', { [name]: { outcome: 'failed', reason: 'ENOENT' } }, 'cannot be read (ENOENT)'],
    ['was not opened', {}, 'cannot be read (not opened)'],
    ['is empty', { [name]: read(' \n') }, 'is empty'],
  ])('is refused when its file %s, without its path', (_name, files, words) => {
    const filled = fillInSecrets(environment, files)
    expect(filled.problems).toEqual([{ secret: name, text: `The file in ${name}_FILE ${words}` }])
    expect(filled.environment[name]).toBeUndefined()
  })
})

test('every problem is named at once, and no value and no path is repeated', () => {
  const filled = fillInSecrets(
    { TOKEN_KEY: VALUE, TOKEN_KEY_FILE: PATH, ANTHROPIC_API_KEY_FILE: PATH, DATABASE_URL_FILE: PATH },
    { TOKEN_KEY: read(OTHER_VALUE), DATABASE_URL: read(OTHER_VALUE) },
  )
  expect(texts(filled)).toEqual([
    'Only one of TOKEN_KEY and TOKEN_KEY_FILE can be set',
    'The file in ANTHROPIC_API_KEY_FILE cannot be read (not opened)',
  ])
  expect(JSON.stringify(filled.problems)).not.toMatch(/marked/)
})

test('a command can ask for only the secrets that it uses', () => {
  const environment = { DATABASE_URL_FILE: PATH, TOKEN_KEY_FILE: PATH }
  expect(fillInSecrets(environment, { DATABASE_URL: read(VALUE) }, ['DATABASE_URL'])).toEqual({
    environment: { ...environment, DATABASE_URL: VALUE },
    problems: [],
  })
})
