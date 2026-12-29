import { mkdir, readdir, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import {
  FOLDER_IN_REPOSITORY,
  isInsideOf,
  readBackupFolder,
  readRowCounts,
  UNREADABLE_ROW_COUNTS,
  type RowCounts,
} from '@open-requests/core/backups'
import { REPOSITORY } from './folders.ts'

export const ONLY_OWNER_MAY_OPEN = 0o700
export const ONLY_OWNER_MAY_READ = 0o600

export const COUNT_ROWS = `SELECT json_object_agg(
  format('%s.%s', table_schema, table_name),
  (xpath('/row/count/text()', query_to_xml(format('SELECT count(*) FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint
  ORDER BY table_schema, table_name)
FROM information_schema.tables
WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema');`

export const openBackupFolder = async (): Promise<string> => {
  const read = readBackupFolder(process.env, REPOSITORY)
  if (read.outcome === 'failed') throw new Error(read.reason)
  await mkdir(read.folder, { recursive: true, mode: ONLY_OWNER_MAY_OPEN })
  const folder = await realpath(read.folder)
  if (isInsideOf(await realpath(REPOSITORY), folder)) throw new Error(FOLDER_IN_REPOSITORY.reason)
  return folder
}

export const listBackupFiles = (folder: string): Promise<string[]> => readdir(join(folder))

export const expectRowCounts = (text: string): RowCounts => {
  const counts = readRowCounts(text)
  if (counts === null) throw new Error(UNREADABLE_ROW_COUNTS.reason)
  return counts
}
