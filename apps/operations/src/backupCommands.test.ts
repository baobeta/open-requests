import { expect, test } from 'vite-plus/test'
import { REPOSITORY } from './folders.ts'
import { runProgram } from './runProgram.ts'

const run = (command: string, settings: Record<string, string>) =>
  runProgram(process.execPath, [`src/${command}.ts`], {
    environment: {
      ...process.env,
      DATABASE_URL: '',
      DATABASE_URL_FILE: '',
      DATABASE_CONTAINER: '',
      BACKUP_FOLDER: '',
      ...settings,
    },
  })

test.each<[string, Record<string, string>, string]>([
  ['without a database server', {}, 'needs a Postgres server'],
  ['without a folder', { DATABASE_CONTAINER: 'some-container' }, 'BACKUP_FOLDER must be'],
  [
    'into the repository',
    { DATABASE_CONTAINER: 'some-container', BACKUP_FOLDER: `${REPOSITORY}backups` },
    'outside of the repository',
  ],
  ['with a file that is not there', { DATABASE_URL_FILE: '/nowhere/some-secret' }, 'DATABASE_URL_FILE cannot be read'],
])('no backup is made %s, and one line says why', async (_name, settings, words) => {
  const { exitCode, output, complaints } = await run('backupCommand', settings)
  expect({ exitCode, output }).toEqual({ exitCode: 1, output: '' })
  expect(complaints).toContain(words)
  expect(complaints.split('\n')).toHaveLength(1)
  expect(complaints).not.toContain('some-secret')
})
