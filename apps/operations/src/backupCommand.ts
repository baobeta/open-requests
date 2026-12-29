import { randomUUID } from 'node:crypto'
import { open, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  describeBackup,
  describeFailedBackup,
  describeWarnings,
  ENDING_OF_DUMP,
  ENDING_OF_RECORD,
  ENDING_OF_UNFINISHED_DUMP,
  END_OF_ROW_COUNTS,
  nameBackup,
  separateRowCounts,
  START_OF_ROW_COUNTS,
  UNREADABLE_ROW_COUNTS,
  writeBackupRecord,
} from '@open-requests/core/backups'
import { computeChecksum, COUNT_ROWS, ONLY_OWNER_MAY_READ, openBackupFolder } from './backupParts.ts'
import { findDatabase, runInDatabase } from './databaseShell.ts'
import { runCommand } from './runCommand.ts'

const CONTAINER = `open-requests-backup-${randomUUID()}`

const DUMP_AND_COUNT_AT_ONE_MOMENT = `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT pg_export_snapshot() AS snapshot \\gset
\\setenv SNAPSHOT :snapshot
\\! pg_dump --format=custom --compress=9 --no-owner --no-privileges --snapshot="$SNAPSHOT"
\\if :SHELL_ERROR
DO $$ BEGIN RAISE EXCEPTION 'pg_dump failed'; END $$;
\\endif
\\o |cat >&2
\\qecho ${START_OF_ROW_COUNTS}
${COUNT_ROWS}
\\qecho ${END_OF_ROW_COUNTS}
\\o
COMMIT;
`

await runCommand({
  run: async (signal) => {
    const database = await findDatabase()
    const folder = await openBackupFolder()
    const path = join(folder, nameBackup(new Date()))
    const unfinished = `${path}${ENDING_OF_UNFINISHED_DUMP}`
    const file = await open(unfinished, 'wx', ONLY_OWNER_MAY_READ)
    try {
      const { exitCode, complaints } = await runInDatabase(database, {
        input: DUMP_AND_COUNT_AT_ONE_MOMENT,
        outputFile: file.fd,
        nameOfNewContainer: CONTAINER,
        signal,
      })
      if (exitCode !== 0) throw new Error(describeFailedBackup(complaints).reason)
      const { rowCounts, warnings } = separateRowCounts(complaints)
      if (warnings !== '') console.error(describeWarnings(warnings))
      if (rowCounts === null) throw new Error(UNREADABLE_ROW_COUNTS.reason)
      await file.sync()
      const record = writeBackupRecord({ rowCounts, checksum: await computeChecksum(unfinished) })
      await writeFile(`${path}${ENDING_OF_RECORD}`, record, { flag: 'wx', mode: ONLY_OWNER_MAY_READ })
      await rename(unfinished, `${path}${ENDING_OF_DUMP}`)
      console.log(describeBackup(`${path}${ENDING_OF_DUMP}`, rowCounts))
      return 0
    } finally {
      await file.close()
      await rm(unfinished, { force: true })
    }
  },
})
