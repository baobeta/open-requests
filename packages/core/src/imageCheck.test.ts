import { describe, expect, test } from 'vite-plus/test'
import { findProblemsOfImage, searchMarks, type LookAtImage } from './imageCheck.ts'

const worker: LookAtImage = {
  name: 'worker',
  userId: '10001',
  changedItsOwnFiles: false,
  files: ['app/apps/worker/src/workerCommand.ts', 'app/node_modules/.pnpm/pg@8.23.1/node_modules/pg/lib/index.js'],
  foundSecrets: [],
  foundKnownText: true,
  refusals: [{ program: 'worker', exitCode: 1, text: 'The worker needs a Postgres server in DATABASE_URL' }],
}

const server: LookAtImage = { ...worker, name: 'server', files: [...worker.files, 'app/apps/web/dist/index.html'] }

test('images with only the programs have no problem', () => {
  expect(findProblemsOfImage(server)).toEqual([])
  expect(findProblemsOfImage(worker)).toEqual([])
})

describe('a problem of an image is named:', () => {
  test.each<[string, Partial<LookAtImage>, string]>([
    ['it runs with every right', { userId: '0' }, 'every right'],
    ['nobody knows its user', { userId: '' }, 'every right'],
    ['the program can change itself', { changedItsOwnFiles: true }, 'can change its own files'],
    ['a secret is in a layer', { foundSecrets: ['.env', 'data/token-key'] }, 'the secrets of .env, data/token-key'],
    ['the search cannot find anything', { foundKnownText: false }, 'proves nothing'],
    ['a program starts without a database', { refusals: [{ program: 'migrate', exitCode: 0, text: '' }] }, 'migrate'],
    [
      'a program had to be stopped',
      { refusals: [{ program: 'migrate', exitCode: 137, text: 'DATABASE_URL' }] },
      'migrate',
    ],
    [
      'a program ends for another reason',
      { refusals: [{ program: 'migrate', exitCode: 1, text: 'Cannot find module' }] },
      'migrate',
    ],
    ['the page is missing', { name: 'server' }, 'the built page is missing'],
  ])('%s', (_name, change, words) => {
    expect(findProblemsOfImage({ ...worker, ...change })).toEqual([expect.stringContaining(words)])
  })

  test.each([
    'app/.env',
    'app/apps/server/.env.local',
    'app/data/database/PG_VERSION',
    'app/packages/gmail/src/fakeGoogle.ts',
    'app/apps/server/src/signInTrial.ts',
    'app/apps/server/src/trialGoogleCommand.ts',
    'app/apps/server/src/testWorld.ts',
    'app/packages/core/src/list.test.ts',
    'app/node_modules/.pnpm/node_modules/vite-plus/package.json',
    'app/.git/config',
  ])('it holds %s', (file) => {
    expect(findProblemsOfImage({ ...worker, files: [...worker.files, file] })).toEqual([expect.stringContaining(file)])
  })
})

test('a mark is found also when it is cut into two parts', () => {
  const marks = ['some-mark', 'other-mark']
  const first = searchMarks('text some-', marks)
  expect(first.found).toEqual([])
  expect(searchMarks(`${first.rest}mark and more`, marks).found).toEqual(['some-mark'])
})
