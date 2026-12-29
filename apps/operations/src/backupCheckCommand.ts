import { randomUUID } from 'node:crypto'
import { open, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  compareRowCounts,
  describeBadBackup,
  describeBadChecksum,
  describeGoodBackup,
  describeUnfinishedBackup,
  ENDING_OF_DUMP,
  ENDING_OF_RECORD,
  findNewestBackup,
  findUnfinishedBackupAfter,
  NO_BACKUP,
  readBackupRecord,
  UNREADABLE_RECORD,
} from '@open-requests/core/backups'
import { computeChecksum, COUNT_ROWS, expectRowCounts, listBackupFiles, openBackupFolder } from './backupParts.ts'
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
    const files = await listBackupFiles(folder)
    const newest = findNewestBackup(files)
    if (newest === null) throw new Error(NO_BACKUP.reason)
    const unfinished = findUnfinishedBackupAfter(newest, files)
    if (unfinished !== null) throw new Error(describeUnfinishedBackup(unfinished).reason)
    const path = join(folder, `${newest}${ENDING_OF_DUMP}`)
    const record = readBackupRecord(await readFile(join(folder, `${newest}${ENDING_OF_RECORD}`), 'utf8'))
    if (record === null) throw new Error(UNREADABLE_RECORD.reason)
    if ((await computeChecksum(path)) !== record.checksum) throw new Error(describeBadChecksum(path).reason)
    await startLonelyPostgres(CONTAINER, signal)
    await restoreIntoContainer(path, signal)
    const restored = expectRowCounts(await askDocker(['exec', CONTAINER, ...READ_ROW_COUNTS]))
    const differences = compareRowCounts(record.rowCounts, restored)
    if (differences.length > 0) throw new Error(describeBadBackup(path, differences).reason)
    console.log(describeGoodBackup({ name: newest, path, rowCounts: record.rowCounts, now: new Date() }))
    return 0
  },
  cleanUp: () => removeContainer(CONTAINER),
})
