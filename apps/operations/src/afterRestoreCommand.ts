import { randomUUID } from 'node:crypto'
import { describeAfterRestore, describeFailedEnding } from '@open-requests/core/backups'
import { findDatabase, runInDatabase } from './databaseShell.ts'
import { runCommand } from './runCommand.ts'

const CONTAINER = `open-requests-after-restore-${randomUUID()}`
const END_SESSIONS = `BEGIN;
SELECT 'DELETE FROM sign_in_attempt' WHERE to_regclass('sign_in_attempt') IS NOT NULL \\gexec
WITH ended AS (DELETE FROM session RETURNING 1) SELECT count(*) FROM ended;
COMMIT;
`

await runCommand({
  run: async (signal) => {
    const database = await findDatabase()
    const ended = await runInDatabase(database, { input: END_SESSIONS, nameOfNewContainer: CONTAINER, signal })
    if (ended.exitCode !== 0) throw new Error(describeFailedEnding(ended.complaints).reason)
    console.log(describeAfterRestore(Number(ended.output)))
    return 0
  },
})
