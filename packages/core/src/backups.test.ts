import { describe, expect, test } from 'vite-plus/test'
import {
  describeAfterRestore,
  canOthersWrite,
  compareRowCounts,
  describeBadChecksum,
  describeConnection,
  describeFailedBackup,
  describeGoodBackup,
  describeWarnings,
  findNewestBackup,
  findUnfinishedBackupAfter,
  isInsideOf,
  nameBackup,
  readBackupFolder,
  readBackupSource,
  readBackupRecord,
  readRowCounts,
  separateRowCounts,
  END_OF_ROW_COUNTS,
  START_OF_ROW_COUNTS,
  writeBackupRecord,
} from './backups.ts'

const REPOSITORY = '/home/mia/open-requests'
const failed = (words: string) => ({ outcome: 'failed', reason: expect.stringContaining(words) })

describe('the folder for backups', () => {
  test('is an absolute path outside of the repository', () => {
    expect(readBackupFolder({ BACKUP_FOLDER: ' /backups/requests/ ' }, REPOSITORY)).toEqual({
      outcome: 'read',
      folder: '/backups/requests',
    })
    expect(readBackupFolder({ BACKUP_FOLDER: `${REPOSITORY}-backups` }, REPOSITORY)).toMatchObject({ outcome: 'read' })
  })

  test.each([undefined, '', 'backups', './backups', '/backups/../home', '/', '~/backups'])('cannot be %s', (folder) => {
    expect(readBackupFolder({ BACKUP_FOLDER: folder }, REPOSITORY)).toEqual(failed('BACKUP_FOLDER must be'))
  })

  test.each([REPOSITORY, `${REPOSITORY}/`, `${REPOSITORY}/data/backups`])(
    'cannot be %s, because the emails could get into Git or into an image',
    (folder) => {
      expect(readBackupFolder({ BACKUP_FOLDER: folder }, REPOSITORY)).toEqual(failed('outside of the repository'))
    },
  )

  test.each([
    [0o700, false],
    [0o755, false],
    [0o40700, false],
    [0o770, true],
    [0o702, true],
    [0o41777, true],
  ])('with the rights %o is open to the writing of others: %s', (rights, isOpen) => {
    expect(canOthersWrite(rights)).toBe(isOpen)
  })

  test('is compared by whole names of folders', () => {
    expect(isInsideOf('/a/b', '/a/b/c')).toBe(true)
    expect(isInsideOf('/a/b', '/a/bc')).toBe(false)
  })
})

describe('the database to back up', () => {
  test('is in a container or behind an address', () => {
    expect(readBackupSource({ DATABASE_CONTAINER: ' open-requests-database-1 ' })).toEqual({
      outcome: 'read',
      source: { kind: 'container', container: 'open-requests-database-1' },
    })
    expect(readBackupSource({ DATABASE_URL: 'postgres://localhost/requests' })).toEqual({
      outcome: 'read',
      source: { kind: 'address', address: 'postgres://localhost/requests' },
    })
  })

  test('cannot be a folder, and the reason says what to do instead', () => {
    expect(readBackupSource({})).toEqual(failed('copy the folder'))
    expect(readBackupSource({ DATABASE_URL: 'file:///some/folder' })).toEqual(failed('copy the folder'))
  })

  test('cannot be named twice', () => {
    expect(readBackupSource({ DATABASE_CONTAINER: 'a', DATABASE_URL: 'postgres://localhost/b' })).toEqual(
      failed('Only one of'),
    )
  })

  test.each(['--privileged', 'a b', 'a;b'])('cannot be the container %s', (container) => {
    expect(readBackupSource({ DATABASE_CONTAINER: container })).toEqual(failed('DATABASE_CONTAINER must be'))
  })

  test('is refused like everywhere else when the way to it is not protected, without its password', () => {
    const read = readBackupSource({ DATABASE_URL: 'postgres://mia:some-secret@server.example/requests' })
    expect(read).toEqual(failed('sslmode=verify-full'))
    expect(JSON.stringify(read)).not.toContain('some-secret')
  })
})

describe('the way from a container to the database', () => {
  const server = {
    host: 'db.example',
    port: '',
    user: 'mia',
    password: 'some-secret',
    database: 'requests',
    isEncrypted: true,
    certificatePath: null,
  }
  const settings = {
    PGHOST: 'db.example',
    PGPORT: '5432',
    PGUSER: 'mia',
    PGPASSWORD: 'some-secret',
    PGDATABASE: 'requests',
    PGSSLMODE: 'verify-full',
  }

  test.each(['127.0.0.1', 'localhost', '127.0.0.2'])('leads to this computer at %s', (host) => {
    const onThisComputer = { ...server, host, port: '5433', isEncrypted: false }
    const plain = { ...settings, PGPORT: '5433', PGSSLMODE: 'prefer' }
    expect(describeConnection(onThisComputer, 'darwin')).toEqual({
      settings: { ...plain, PGHOST: 'host.docker.internal' },
      certificate: null,
      usesNetworkOfThisComputer: false,
    })
    expect(describeConnection(onThisComputer, 'linux')).toEqual({
      settings: { ...plain, PGHOST: host },
      certificate: null,
      usesNetworkOfThisComputer: true,
    })
  })

  test('is encrypted and checked for every other server, with its own certificate when one is named', () => {
    const connection = { settings, certificate: { kind: 'known-authorities' }, usesNetworkOfThisComputer: false }
    expect(describeConnection(server, 'linux')).toEqual(connection)
    expect(describeConnection({ ...server, certificatePath: '/certificates/db.crt' }, 'linux')).toEqual({
      ...connection,
      certificate: { kind: 'file', path: '/certificates/db.crt' },
    })
  })
})

test('the newest complete backup is found by its name, and a cut one is ignored', () => {
  const [older, newer] = [new Date('2026-12-28T09:05:03.000Z'), new Date('2026-12-29T00:00:00.000Z')].map(nameBackup)
  expect(older).toBe('open-requests-2026-12-28T09-05-03Z')
  const files = [`${newer}.dump`, `${newer}.json`, `${older}.dump`, `${older}.json`, 'other.dump', 'zoo.json']
  expect(findNewestBackup(files)).toBe(newer)
  expect(findNewestBackup(files.filter((name) => name !== `${newer}.json`))).toBe(older)
  expect(findNewestBackup(['open-requests-2026-12-30T00-00-00Z.dump.part'])).toBeNull()
})

describe('a backup that was not finished', () => {
  const [older, newer] = ['open-requests-2026-12-28T09-05-03Z', 'open-requests-2026-12-29T00-00-00Z']
  const complete = [`${older}.dump`, `${older}.json`]

  test.each([
    ['the start of a dump', [`${newer}.dump.part`]],
    ['the start of a dump and the numbers', [`${newer}.dump.part`, `${newer}.json`]],
    ['only the numbers', [`${newer}.json`]],
    ['a dump without the numbers', [`${newer}.dump`]],
  ])('is noticed when it left %s and is newer than the good one', (_name, left) => {
    expect(findUnfinishedBackupAfter(older, [...complete, ...left])).toBe(newer)
  })

  test('does not matter when it is older than the good one, and other files do not matter either', () => {
    const good = [`${newer}.dump`, `${newer}.json`]
    expect(findUnfinishedBackupAfter(newer, [...good, `${older}.dump.part`, 'zoo.json', 'zoo.dump.part'])).toBeNull()
  })
})

test('the operator reads how old the checked backup is', () => {
  const name = 'open-requests-2026-12-28T09-05-03Z'
  const now = new Date('2026-12-31T10:00:00.000Z')
  expect(describeGoodBackup({ name, path: `/backups/${name}.dump`, rowCounts: { a: 2 }, now })).toBe(
    `The backup /backups/${name}.dump can be restored. It was made 3 days ago. 2 rows in 1 table came back, the same as at the time of the backup`,
  )
})

test('the operator reads what Postgres says about a backup, whether it was made or not', () => {
  expect(describeFailedBackup('some words')).toEqual(failed('The backup was not made\nsome words'))
  expect(describeWarnings('some words')).toBe('Postgres says:\nsome words')
})

test.each([
  [0, 'No session came back with the backup'],
  [1, '1 session that came back with the backup was ended'],
  [3, '3 sessions that came back with the backup were ended'],
])('the operator reads how many people must sign in again after a restore: %i', (count, words) => {
  expect(describeAfterRestore(count)).toContain(words)
})

describe('the record beside a dump', () => {
  const record = { rowCounts: { 'public.thread': 3 }, checksum: 'ab'.repeat(32) }

  test('comes back as it was written', () => {
    expect(readBackupRecord(writeBackupRecord(record))).toEqual(record)
  })

  test.each(['', '{"public.thread": 3}', '{"rowCounts": {"public.thread": 3}}', '{"rowCounts": {}, "checksum": "ab"}'])(
    'is refused when it is %s',
    (text) => {
      expect(readBackupRecord(text)).toBeNull()
    },
  )

  test('tells the operator when the dump is not the one that was written', () => {
    expect(describeBadChecksum('/backups/a.dump')).toEqual(failed('/backups/a.dump is not as it was written'))
  })
})

describe('the numbers of rows', () => {
  test('are found between the warnings of Postgres, and every warning is kept for the operator', () => {
    const text = [
      'WARNING:  database "requests" has a collation version mismatch',
      START_OF_ROW_COUNTS,
      '{"public.thread": 3}',
      END_OF_ROW_COUNTS,
      'HINT:  some advice',
    ].join('\n')
    expect(separateRowCounts(text)).toEqual({
      rowCounts: { 'public.thread': 3 },
      warnings: 'WARNING:  database "requests" has a collation version mismatch\nHINT:  some advice',
    })
  })

  test.each(['', '{"public.thread": 3}', `${START_OF_ROW_COUNTS}\n{"public.thread": 3}`])(
    'are missing when they do not stand between their two lines: %s',
    (text) => {
      expect(separateRowCounts(text)).toEqual({ rowCounts: null, warnings: text })
    },
  )

  test('are read only when they are numbers', () => {
    expect(readRowCounts('{"public.thread": 3}')).toEqual({ 'public.thread': 3 })
    for (const text of ['', '{}', '[]', '{"public.thread": "3"}', 'null']) expect(readRowCounts(text)).toBeNull()
  })

  test('are the same after a good restore', () => {
    expect(compareRowCounts({ a: 1, b: 0 }, { b: 0, a: 1 })).toEqual([])
  })

  test('name every table that differs, is missing or is new', () => {
    expect(compareRowCounts({ a: 1, b: 2 }, { a: 1, b: 3 })).toEqual(['b had 2 rows in the backup and has 3 now'])
    expect(compareRowCounts({ a: 1 }, {})).toEqual(['a had 1 row in the backup and is missing now'])
    expect(compareRowCounts({}, { c: 0 })).toEqual(['c was not in the backup and has 0 rows now'])
  })
})
