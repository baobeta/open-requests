import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { rootCertificates } from 'node:tls'
import {
  describeConnection,
  readBackupSource,
  type BackupSource,
  type ServerOfDatabase,
} from '@open-requests/core/backups'
import { fillInSecrets } from '@open-requests/core/secretFiles'
import { readSecretFiles } from '@open-requests/store/readSecretFiles'
import { removeContainer, runDocker } from './docker.ts'
import type { Finished, RunOptions } from './runProgram.ts'
import { POSTGRES_IMAGE } from './temporaryPostgres.ts'

const CERTIFICATE_IN_CONTAINER = '/certificate.crt'
const PSQL = ['psql', '--no-psqlrc', '--quiet', '--no-align', '--tuples-only', '--set=ON_ERROR_STOP=1']
const USER_AND_DATABASE_OF_THE_CONTAINER = 'PGUSER="${POSTGRES_USER:-postgres}" PGDATABASE="${POSTGRES_DB:-$PGUSER}"'

type Shell = Pick<RunOptions, 'input' | 'outputFile' | 'signal'> & { nameOfNewContainer: string }

const runInside = (container: string, shell: Shell): Promise<Finished> => {
  const command = `export ${USER_AND_DATABASE_OF_THE_CONTAINER}; exec ${PSQL.join(' ')}`
  return runDocker(['exec', '--interactive', '--user', 'postgres', container, 'sh', '-c', command], shell)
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

const runBeside = async (address: string, { nameOfNewContainer, ...wishes }: Shell): Promise<Finished> => {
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
    const place = ['--name', nameOfNewContainer, ...network, ...encryption, ...names]
    return await runDocker(['run', '--rm', '--interactive', ...place, POSTGRES_IMAGE, ...PSQL], {
      ...wishes,
      added: settings,
    })
  } finally {
    await rm(folder, { recursive: true, force: true })
    await removeContainer(nameOfNewContainer)
  }
}

export const runInDatabase = (source: BackupSource, shell: Shell): Promise<Finished> =>
  source.kind === 'container' ? runInside(source.container, shell) : runBeside(source.address, shell)

export const findDatabase = async (): Promise<BackupSource> => {
  const files = await readSecretFiles(process.env, ['DATABASE_URL'])
  const { environment, problems } = fillInSecrets(process.env, files, ['DATABASE_URL'])
  const [problem] = problems
  if (problem) throw new Error(problem.text)
  const read = readBackupSource(environment)
  if (read.outcome === 'failed') throw new Error(read.reason)
  return read.source
}
