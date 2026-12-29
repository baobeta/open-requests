import { existsSync } from 'node:fs'
import { chmod, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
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

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'open-requests-backup-commands-'))
})
afterEach(() => rm(folder, { recursive: true }))

const expectRefusal = async (command: string, settings: Record<string, string>, words: string): Promise<void> => {
  const { exitCode, output, complaints } = await run(command, { DATABASE_CONTAINER: 'some-container', ...settings })
  expect({ exitCode, output }).toEqual({ exitCode: 1, output: '' })
  expect(complaints).toContain(words)
}

test('nothing is changed after a restore without a database server, and one line says why', async () => {
  const { exitCode, output, complaints } = await run('afterRestoreCommand', {})
  expect({ exitCode, output }).toEqual({ exitCode: 1, output: '' })
  expect(complaints).toContain('needs a Postgres server')
  expect(complaints.split('\n')).toHaveLength(1)
})

test('a way into the repository through a link is refused before anything is made there', async () => {
  const link = join(folder, 'link')
  await symlink(REPOSITORY, link)
  const name = `backups-${process.pid}`
  await expectRefusal('backupCommand', { BACKUP_FOLDER: join(link, name) }, 'outside of the repository')
  expect(existsSync(join(REPOSITORY, name))).toBe(false)
})

test.each(['backupCommand', 'backupCheckCommand'])(
  'a folder that others can change is refused, and nothing is written into it (%s)',
  async (command) => {
    await chmod(folder, 0o777)
    await expectRefusal(command, { BACKUP_FOLDER: folder }, 'can be changed by other people')
    expect(await readdir(folder)).toEqual([])
  },
)

const writeBackup = async (name: string, checksum: string): Promise<void> => {
  await writeFile(join(folder, `${name}.dump`), 'not the real thing')
  await writeFile(join(folder, `${name}.json`), JSON.stringify({ rowCounts: { 'public.thread': 1 }, checksum }))
}

test('an older backup is not called good while a newer one is unfinished', async () => {
  await writeBackup('open-requests-2026-12-28T00-00-00Z', 'ab'.repeat(32))
  await writeFile(join(folder, 'open-requests-2026-12-29T00-00-00Z.dump.part'), '')
  await expectRefusal('backupCheckCommand', { BACKUP_FOLDER: folder }, 'open-requests-2026-12-29T00-00-00Z was not')
})

test('a changed backup is noticed before it is restored', async () => {
  await writeBackup('open-requests-2026-12-28T00-00-00Z', 'ab'.repeat(32))
  await expectRefusal('backupCheckCommand', { BACKUP_FOLDER: folder }, 'is not as it was written')
})
