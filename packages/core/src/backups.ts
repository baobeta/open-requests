import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { chooseDatabase } from './databaseChoice.ts'
import { parseJson } from './json.ts'
import type { Environment } from './secretFiles.ts'
import { countOf, describeAge } from './wording.ts'

export type BackupSource = { kind: 'container'; container: string } | { kind: 'address'; address: string }

export type ServerOfDatabase = {
  host: string
  port: string
  user: string
  password: string
  database: string
  isEncrypted: boolean
  certificatePath: string | null
}

export type RowCounts = Record<string, number>

export type BackupRecord = { rowCounts: RowCounts; checksum: string }

export type ConnectionFromContainer = {
  settings: Record<string, string>
  certificate: { kind: 'known-authorities' } | { kind: 'file'; path: string } | null
  usesNetworkOfThisComputer: boolean
}

const failed = (reason: string): Failure => ({ outcome: 'failed', reason })

const ABSOLUTE_FOLDER = /^(?:\/(?!\.{1,2}(?:\/|$))[^/]+)+$/
const NAME_OF_CONTAINER = /^[a-zA-Z0-9][\w.-]*$/
const THIS_COMPUTER = /^(?:localhost|127\.[\d.]+|\[::1\])$/i
const THIS_COMPUTER_SEEN_FROM_A_CONTAINER = 'host.docker.internal'
const USUAL_PORT = '5432'
const NAME_OF_BACKUP = /^open-requests-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})Z$/
const WRITING_OF_GROUP_AND_OTHERS = 0o022

export const ENDING_OF_DUMP = '.dump'
export const ENDING_OF_UNFINISHED_DUMP = '.dump.part'
export const ENDING_OF_RECORD = '.json'
const ENDINGS = [ENDING_OF_DUMP, ENDING_OF_UNFINISHED_DUMP, ENDING_OF_RECORD]

export const START_OF_ROW_COUNTS = 'open-requests-row-counts-start'
export const END_OF_ROW_COUNTS = 'open-requests-row-counts-end'

const WRONG_FOLDER = failed(
  'BACKUP_FOLDER must be the full path of a folder for the backups, for example /var/backups/open-requests',
)

export const FOLDER_IN_REPOSITORY = failed(
  'BACKUP_FOLDER must be outside of the repository, because a backup holds the text of emails and could get into Git or into an image',
)

export const FOLDER_OPEN_TO_OTHERS = failed(
  'BACKUP_FOLDER can be changed by other people of this computer, who could then exchange a backup. Allow it only to yourself with: chmod 700, and the path of the folder',
)

const NO_SERVER = failed(
  'This command needs a Postgres server, in DATABASE_URL or in DATABASE_CONTAINER. For a database in a folder, stop the page and copy the folder',
)

const TWO_DATABASES = failed('Only one of DATABASE_CONTAINER and DATABASE_URL can be set')

const WRONG_CONTAINER = failed(
  'DATABASE_CONTAINER must be the name of the container with Postgres, for example open-requests-database-1',
)

export const NO_BACKUP = failed('There is no complete backup in BACKUP_FOLDER. Make one with: vp run backup')

export const UNREADABLE_ROW_COUNTS = failed('The numbers of rows could not be read')

export const UNREADABLE_RECORD = failed(
  'The file beside the dump, with the numbers of rows and the checksum, could not be read. Make a new backup with: vp run backup',
)

export const isInsideOf = (outer: string, inner: string): boolean => inner === outer || inner.startsWith(`${outer}/`)

export const canOthersWrite = (rights: number): boolean => (rights & WRITING_OF_GROUP_AND_OTHERS) !== 0

const withoutLastSlash = (path: string): string => path.replace(/\/+$/, '')

export const readBackupFolder = (
  environment: Environment,
  repository: string,
): { outcome: 'read'; folder: string } | Failure => {
  const folder = withoutLastSlash(environment.BACKUP_FOLDER?.trim() ?? '')
  if (!ABSOLUTE_FOLDER.test(folder)) return WRONG_FOLDER
  return isInsideOf(withoutLastSlash(repository), folder) ? FOLDER_IN_REPOSITORY : { outcome: 'read', folder }
}

export const readBackupSource = (environment: Environment): { outcome: 'read'; source: BackupSource } | Failure => {
  const container = environment.DATABASE_CONTAINER?.trim() ?? ''
  const address = environment.DATABASE_URL?.trim() ?? ''
  if (container !== '') {
    if (address !== '') return TWO_DATABASES
    return NAME_OF_CONTAINER.test(container)
      ? { outcome: 'read', source: { kind: 'container', container } }
      : WRONG_CONTAINER
  }
  const choice = chooseDatabase({ DATABASE_URL: address })
  if (choice.outcome === 'failed') return choice
  return choice.kind === 'postgres'
    ? { outcome: 'read', source: { kind: 'address', address: choice.address } }
    : NO_SERVER
}

const chooseCertificate = (path: string | null): ConnectionFromContainer['certificate'] =>
  path === null ? { kind: 'known-authorities' } : { kind: 'file', path }

export const describeConnection = (
  { host, port, user, password, database, isEncrypted, certificatePath }: ServerOfDatabase,
  platform: string,
): ConnectionFromContainer => {
  const isOnThisComputer = THIS_COMPUTER.test(host)
  const usesNetworkOfThisComputer = isOnThisComputer && platform === 'linux'
  return {
    settings: {
      PGHOST: isOnThisComputer && !usesNetworkOfThisComputer ? THIS_COMPUTER_SEEN_FROM_A_CONTAINER : host,
      PGPORT: port || USUAL_PORT,
      PGUSER: user,
      PGPASSWORD: password,
      PGDATABASE: database,
      PGSSLMODE: isEncrypted ? 'verify-full' : 'prefer',
    },
    certificate: isEncrypted ? chooseCertificate(certificatePath) : null,
    usesNetworkOfThisComputer,
  }
}

export const nameBackup = (now: Date): string =>
  `open-requests-${now.toISOString().slice(0, 'yyyy-mm-ddThh:mm:ss'.length).replaceAll(':', '-')}Z`

const listNamesOfBackups = (files: string[]): string[] => {
  const names = ENDINGS.flatMap((ending) =>
    files.filter((file) => file.endsWith(ending)).map((file) => file.slice(0, -ending.length)),
  )
  return [...new Set(names)].filter((name) => NAME_OF_BACKUP.test(name)).toSorted()
}

const isCompleteIn = (files: string[], name: string): boolean =>
  [ENDING_OF_DUMP, ENDING_OF_RECORD].every((ending) => files.includes(`${name}${ending}`))

export const findNewestBackup = (files: string[]): string | null =>
  listNamesOfBackups(files).findLast((name) => isCompleteIn(files, name)) ?? null

export const findUnfinishedBackupAfter = (complete: string, files: string[]): string | null =>
  listNamesOfBackups(files).findLast((name) => name > complete && !isCompleteIn(files, name)) ?? null

export const describeUnfinishedBackup = (name: string): Failure =>
  failed(
    `The backup ${name} was not finished, or it is still being made. See why, delete its files and make a new one with: vp run backup`,
  )

const rowCountsSchema = z
  .record(z.string(), z.number().int().nonnegative())
  .refine((counts) => Object.keys(counts).length > 0)

export const readRowCounts = (text: string): RowCounts | null => rowCountsSchema.safeParse(parseJson(text)).data ?? null

const backupRecordSchema = z.strictObject({
  rowCounts: rowCountsSchema,
  checksum: z.string().regex(/^[0-9a-f]{64}$/),
})

export const readBackupRecord = (text: string): BackupRecord | null =>
  backupRecordSchema.safeParse(parseJson(text)).data ?? null

export const writeBackupRecord = (record: BackupRecord): string => `${JSON.stringify(record, null, 2)}\n`

export const separateRowCounts = (text: string): { rowCounts: RowCounts | null; warnings: string } => {
  const lines = text.split('\n')
  const start = lines.indexOf(START_OF_ROW_COUNTS)
  const end = lines.indexOf(END_OF_ROW_COUNTS)
  if (start === -1 || end < start) return { rowCounts: null, warnings: text }
  return {
    rowCounts: readRowCounts(lines.slice(start + 1, end).join('\n')),
    warnings: [...lines.slice(0, start), ...lines.slice(end + 1)].join('\n'),
  }
}

const describeDifference = (table: string, before: number | undefined, after: number | undefined): string | null => {
  if (before === after) return null
  const past = before === undefined ? 'was not in the backup' : `had ${countOf(before, 'row')} in the backup`
  return `${table} ${past} and ${after === undefined ? 'is missing now' : `has ${before === undefined ? countOf(after, 'row') : after} now`}`
}

export const compareRowCounts = (before: RowCounts, after: RowCounts): string[] =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .toSorted()
    .flatMap((table) => describeDifference(table, before[table], after[table]) ?? [])

const countRows = (counts: RowCounts): string => {
  const rowCount = Object.values(counts).reduce((sum, count) => sum + count, 0)
  return `${countOf(rowCount, 'row')} in ${countOf(Object.keys(counts).length, 'table')}`
}

export const describeFailedBackup = (complaints: string): Failure => failed(`The backup was not made\n${complaints}`)

export const describeWarnings = (warnings: string): string => `Postgres says:\n${warnings}`

export const describeBackup = (path: string, counts: RowCounts): string =>
  `The backup is in ${path}. It holds ${countRows(counts)}, also the text of emails. Check it with: vp run backup-check`

export const describeAfterRestore = (endedCount: number): string => {
  const ended =
    endedCount === 0
      ? 'No session came back with the backup'
      : `${countOf(endedCount, 'session')} that came back with the backup ${endedCount === 1 ? 'was' : 'were'} ended`
  return `${ended}. Everybody signs in again. Now the page and the worker can start`
}

export const describeFailedEnding = (complaints: string): Failure =>
  failed(
    `The sessions of the backup still count. Do not start the page before this command worked. Postgres says:\n${complaints}`,
  )

const readTimeOfBackup = (name: string): string => name.replace(NAME_OF_BACKUP, '$1T$2:$3:$4Z')

export type CheckedBackup = { name: string; path: string; rowCounts: RowCounts; now: Date }

export const describeGoodBackup = ({ name, path, rowCounts, now }: CheckedBackup): string =>
  `The backup ${path} can be restored. It was made ${describeAge(readTimeOfBackup(name), now)}. ${countRows(rowCounts)} came back, the same as at the time of the backup`

export const describeBadChecksum = (path: string): Failure =>
  failed(
    `The backup ${path} is not as it was written, because its checksum is another one. Do not restore it. Use an older backup, and check the disk`,
  )

export const describeBadBackup = (path: string, differences: string[]): Failure =>
  failed(`The backup ${path} came back differently: ${differences.join(', ')}`)
