import { randomUUID } from 'node:crypto'
import { mkdtemp, open, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { rootCertificates } from 'node:tls'
import {
  describeBackup,
  describeConnection,
  describeWarnings,
  ENDING_OF_DUMP,
  ENDING_OF_RECORD,
  ENDING_OF_UNFINISHED_DUMP,
  END_OF_ROW_COUNTS,
  nameBackup,
  readBackupSource,
  separateRowCounts,
  START_OF_ROW_COUNTS,
  UNREADABLE_ROW_COUNTS,
  writeBackupRecord,
  type BackupSource,
  type ServerOfDatabase,
} from '@open-requests/core/backups'
import { fillInSecrets } from '@open-requests/core/secretFiles'
import { readSecretFiles } from '@open-requests/store/readSecretFiles'
import { computeChecksum, COUNT_ROWS, ONLY_OWNER_MAY_READ, openBackupFolder } from './backupParts.ts'
import { removeContainer, runDocker } from './docker.ts'
import { runCommand } from './runCommand.ts'
import type { Finished } from './runProgram.ts'
import { POSTGRES_IMAGE } from './temporaryPostgres.ts'

const CONTAINER = `open-requests-backup-${randomUUID()}`
const CERTIFICATE_IN_CONTAINER = '/certificate.crt'
const PSQL = ['psql', '--no-psqlrc', '--quiet', '--no-align', '--tuples-only', '--set=ON_ERROR_STOP=1']
const USER_AND_DATABASE_OF_THE_CONTAINER = 'PGUSER="${POSTGRES_USER:-postgres}" PGDATABASE="${POSTGRES_DB:-$PGUSER}"'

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

type Dumping = { input: string; outputFile: number; signal: AbortSignal }

const dumpInside = (container: string, dumping: Dumping): Promise<Finished> => {
  const command = `export ${USER_AND_DATABASE_OF_THE_CONTAINER}; exec ${PSQL.join(' ')}`
  return runDocker(['exec', '--interactive', '--user', 'postgres', container, 'sh', '-c', command], dumping)
}

const readServer = (address: string): ServerOfDatabase => {
  const { hostname, port, username, password, pathname, searchParams } = new URL(address)
  return {
    host: hostname,
    port,
    user: decodeURIComponent(username),
    password: decodeURIComponent(password),
    database: decodeURIComponent(pathname.slice(1)),
    isEncrypted: searchParams.has('sslmode'),
    certificatePath: searchParams.get('sslrootcert'),
  }
}

const dumpFromAddress = async (address: string, dumping: Dumping): Promise<Finished> => {
  const { settings, certificate, usesNetworkOfThisComputer } = describeConnection(readServer(address), process.platform)
  const folder = await mkdtemp(join(tmpdir(), 'open-requests-backup-'))
  try {
    const known = join(folder, 'known-authorities.crt')
    await writeFile(known, rootCertificates.join('\n'))
    const file = certificate?.kind === 'file' ? resolve(certificate.path) : known
    const encryption =
      certificate === null
        ? []
        : ['--volume', `${file}:${CERTIFICATE_IN_CONTAINER}:ro`, '--env', `PGSSLROOTCERT=${CERTIFICATE_IN_CONTAINER}`]
    const network = usesNetworkOfThisComputer ? ['--network', 'host'] : []
    const names = Object.keys(settings).flatMap((name) => ['--env', name])
    return await runDocker(
      [
        'run',
        '--rm',
        '--interactive',
        '--name',
        CONTAINER,
        ...network,
        ...encryption,
        ...names,
        POSTGRES_IMAGE,
        ...PSQL,
      ],
      { ...dumping, added: settings },
    )
  } finally {
    await rm(folder, { recursive: true, force: true })
    await removeContainer(CONTAINER)
  }
}

const dump = (source: BackupSource, dumping: Dumping): Promise<Finished> =>
  source.kind === 'container' ? dumpInside(source.container, dumping) : dumpFromAddress(source.address, dumping)

const readSource = async (): Promise<BackupSource> => {
  const files = await readSecretFiles(process.env, ['DATABASE_URL'])
  const { environment, problems } = fillInSecrets(process.env, files, ['DATABASE_URL'])
  const [problem] = problems
  if (problem) throw new Error(problem.text)
  const read = readBackupSource(environment)
  if (read.outcome === 'failed') throw new Error(read.reason)
  return read.source
}

await runCommand({
  run: async (signal) => {
    const source = await readSource()
    const folder = await openBackupFolder()
    const path = join(folder, nameBackup(new Date()))
    const unfinished = `${path}${ENDING_OF_UNFINISHED_DUMP}`
    const file = await open(unfinished, 'wx', ONLY_OWNER_MAY_READ)
    try {
      const { exitCode, complaints } = await dump(source, {
        input: DUMP_AND_COUNT_AT_ONE_MOMENT,
        outputFile: file.fd,
        signal,
      })
      if (exitCode !== 0) throw new Error(`The backup was not made\n${complaints}`)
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
