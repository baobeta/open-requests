import { randomUUID } from 'node:crypto'
import { open, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  compareRowCounts,
  describeBadBackup,
  describeGoodBackup,
  ENDING_OF_DUMP,
  ENDING_OF_ROW_COUNTS,
  findNewestBackup,
  NO_BACKUP,
} from '@open-requests/core/backups'
import { COUNT_ROWS, expectRowCounts, listBackupFiles, openBackupFolder } from './backupParts.ts'
import { askDocker, removeContainer } from './docker.ts'
import { runCommand } from './runCommand.ts'
import { startLonelyPostgres } from './temporaryPostgres.ts'

const CONTAINER = `open-requests-backup-check-${randomUUID()}`
const RESTORE = [
  'pg_restore',
  '--exit-on-error',
  '--no-owner',
  '--no-privileges',
  '--username=postgres',
  '--dbname=postgres',
]
const READ_ROW_COUNTS = [
  'psql',
  '--no-psqlrc',
  '--tuples-only',
  '--no-align',
  '--username=postgres',
  '--command',
  COUNT_ROWS,
]

const restoreIntoContainer = async (path: string, signal: AbortSignal): Promise<void> => {
  const dump = await open(path)
  try {
    await askDocker(['exec', '--interactive', CONTAINER, ...RESTORE], { inputFile: dump.fd, signal })
  } finally {
    await dump.close()
  }
}

await runCommand({
  run: async (signal) => {
    const folder = await openBackupFolder()
    const newest = findNewestBackup(await listBackupFiles(folder))
    if (newest === null) throw new Error(NO_BACKUP.reason)
    const path = join(folder, `${newest}${ENDING_OF_DUMP}`)
    const saved = expectRowCounts(await readFile(join(folder, `${newest}${ENDING_OF_ROW_COUNTS}`), 'utf8'))
    await startLonelyPostgres(CONTAINER, signal)
    await restoreIntoContainer(path, signal)
    const restored = expectRowCounts(await askDocker(['exec', CONTAINER, ...READ_ROW_COUNTS]))
    const differences = compareRowCounts(saved, restored)
    if (differences.length > 0) throw new Error(describeBadBackup(path, differences).reason)
    console.log(describeGoodBackup(path, saved))
    return 0
  },
  cleanUp: () => removeContainer(CONTAINER),
})
