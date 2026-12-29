import { describe, expect, test } from 'vite-plus/test'
import { chooseDatabase } from './databaseChoice.ts'
import { fillInSecrets } from './secretFiles.ts'
import { readServerSettings, readWorkerSettings } from './serverSettings.ts'
import { buildSecretsOfTrial, buildSettingsOfTrial, countPerStatus, findLeakedTexts } from './trial.ts'

const RANDOM = { databasePassword: 'ab12', clientSecret: 'cd34', tokenKey: Buffer.alloc(32, 1).toString('base64') }

test('the secrets of a trial fit together: the address of the database holds its password', () => {
  const secrets = buildSecretsOfTrial(RANDOM)
  expect(Object.keys(secrets)).toEqual(['database-password', 'database-url', 'google-client-secret', 'token-key'])
  expect(secrets['database-url']).toContain(`:${secrets['database-password']}@database/`)
  expect(chooseDatabase({ DATABASE_URL: secrets['database-url'] })).toMatchObject({ kind: 'postgres' })
})

test('the page and the worker accept the settings and secrets of a trial', () => {
  const secrets = buildSecretsOfTrial(RANDOM)
  const { environment } = fillInSecrets(
    {
      ...buildSettingsOfTrial('/some/folder'),
      INVENTED_GOOGLE_ADDRESS: 'http://invented-google.localhost:8090',
      DATABASE_URL_FILE: 'a',
      GOOGLE_CLIENT_SECRET_FILE: 'b',
      TOKEN_KEY_FILE: 'c',
    },
    {
      DATABASE_URL: { outcome: 'read', text: secrets['database-url'] },
      GOOGLE_CLIENT_SECRET: { outcome: 'read', text: secrets['google-client-secret'] },
      TOKEN_KEY: { outcome: 'read', text: secrets['token-key'] },
    },
  )
  const written = { ...environment, DATABASE_URL_FILE: '', GOOGLE_CLIENT_SECRET_FILE: '', TOKEN_KEY_FILE: '' }
  expect(readServerSettings(written, 4310, { needsServer: true })).toMatchObject({
    outcome: 'read',
    settings: { publicAddress: 'https://localhost:8443', checkEveryMinutes: 5 },
  })
  expect(readWorkerSettings(written)).toMatchObject({ outcome: 'read' })
})

test('only this computer can open the trial', () => {
  expect(buildSettingsOfTrial('/some/folder')).toMatchObject({ HTTPS_ON: '127.0.0.1', HTTPS_PORT: '8443' })
})

test('the statuses of many answers are counted', () => {
  expect(countPerStatus([302, 302, 429])).toEqual({ 302: 2, 429: 1 })
})

describe('the log of a trial', () => {
  test('may not hold a private text, and only the name of a found text is told', () => {
    const texts = { 'the token key': 'some-key', 'a cookie': 'some-cookie', nothing: '' }
    expect(findLeakedTexts('line with some-key in it', texts)).toEqual(['the token key'])
  })
})
