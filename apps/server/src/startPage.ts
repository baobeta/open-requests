import { parseArgs } from 'node:util'
import type { FastifyInstance } from 'fastify'
import { describeFinderOfPeople } from '@open-requests/core/aiSpending'
import type { Failure } from '@open-requests/core/commandResult'
import { chooseGoogle, USES_INVENTED_GOOGLE } from '@open-requests/core/inventedGoogle'
import {
  DEFAULT_PORT,
  describeStartFailure,
  LOCAL_ADDRESS,
  PAGE_NOT_BUILT,
  readPort,
} from '@open-requests/core/localServer'
import { chooseMailbox, DEFAULT_MAILBOX } from '@open-requests/core/mailboxChoice'
import { refuseOtherDatabase, type MigrationState } from '@open-requests/core/migrations'
import type { PageList } from '@open-requests/core/pageList'
import { readServerSettings, type ServerSettings } from '@open-requests/core/serverSettings'
import { createGmailReader, createGoogleSignIn } from '@open-requests/gmail/googleClient'
import { checkMailbox } from '@open-requests/mailbox/checkMailbox'
import { inventedMailbox } from '@open-requests/mailbox/mailbox'
import { openPeople, openStore } from '@open-requests/store/openStore'
import { readSecretFiles } from '@open-requests/store/readSecretFiles'
import { createProgramLog, createReport, endOnUnexpectedError } from '@open-requests/sync/programLog'
import { stopOnSignal } from '@open-requests/sync/stopOnSignal'
import { nameError } from './errorNames.ts'
import { giveKeyToLibraryOfClaude } from './keyOfClaude.ts'
import { createPageServer, isPageBuilt, startServer, stopServer } from './pageServer.ts'
import { openPageWithChecks } from './pageWithChecks.ts'

const LONGEST_PAUSE_OF_CHECKS_IN_MILLISECONDS = 60_000

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const readOptions = () =>
  parseArgs({
    options: {
      mailbox: { type: 'string', default: DEFAULT_MAILBOX },
      finder: { type: 'string' },
      port: { type: 'string', default: String(DEFAULT_PORT) },
      'needs-server': { type: 'boolean', default: false },
    },
  }).values

type OpenedStorage = { isFolder: boolean; readState: () => Promise<MigrationState | Failure> }

const stopOnOtherDatabase = async ({ isFolder, readState }: OpenedStorage): Promise<void> => {
  if (isFolder) return
  const otherDatabase = refuseOtherDatabase(await readState())
  if (otherDatabase !== null) stop(otherDatabase.reason)
}

const log = createProgramLog()
const report = createReport(log)

const readCurrentTime = (): Date => new Date()

type Address = { port: number; listenAddress: string; publicAddress: string }

const startOrStop = async (server: FastifyInstance, { port, listenAddress, publicAddress }: Address): Promise<void> => {
  const start = await startServer(server, port, listenAddress)
  if (start.outcome === 'failed') stop(describeStartFailure(start.reason, port))
  console.error(`Open ${publicAddress}\nPress Control and C to stop`)
}

const startWithSignIn = async (pageDirectory: string, port: number, settings: ServerSettings): Promise<void> => {
  const opened = await openPeople(process.env)
  if (opened.outcome === 'failed') stop(opened.reason)
  await stopOnOtherDatabase(opened)
  const addresses = chooseGoogle(settings.inventedGoogle)
  const page = openPageWithChecks({
    pageDirectory,
    settings,
    google: createGoogleSignIn(settings, addresses),
    createReader: (refreshToken) => createGmailReader(settings.client, refreshToken, addresses),
    opened,
    longestPause: LONGEST_PAUSE_OF_CHECKS_IN_MILLISECONDS,
    log,
  })
  await startOrStop(page.server, { ...settings, port })
  const missingProgram = page.startChecks()
  if (missingProgram !== null) console.error(missingProgram)
  if (settings.inventedGoogle !== null) console.error(USES_INVENTED_GOOGLE)
  console.error(describeFinderOfPeople(settings.aiFinder))
  stopOnSignal(page.stop)
}

const startWithoutSignIn = async (pageDirectory: string, port: number, finder: string): Promise<void> => {
  const storage = await openStore(process.env, 'invented')
  if (storage.outcome === 'failed') stop(storage.reason)
  await stopOnOtherDatabase(storage)
  const { store, readState, close } = storage
  const checkedMail = Promise.withResolvers<PageList>()
  const server = createPageServer({
    pageDirectory,
    list: checkedMail.promise,
    readDrafts: store.readDrafts,
    marks: store,
    readCurrentTime,
    readState,
    projectFiles: inventedMailbox.files,
    contacts: inventedMailbox.contacts,
    roles: inventedMailbox.roles,
    log,
  })
  await startOrStop(server, {
    port,
    listenAddress: LOCAL_ADDRESS,
    publicAddress: `http://${LOCAL_ADDRESS}:${port}`,
  })
  stopOnSignal(async () => {
    await stopServer(server)
    await close()
  })
  const checked = await checkMailbox(inventedMailbox, finder, {
    store,
    readCurrentTime,
    log: console.error,
    reportFailure: report,
  }).catch((error: unknown) => ({ outcome: 'failed' as const, reason: nameError(error) }))
  if (checked.outcome === 'failed') stop(`The emails could not be checked: ${checked.reason}`)
  checkedMail.resolve(checked.list)
}

export const startPage = async (pageDirectory: string): Promise<void> => {
  endOnUnexpectedError(report)
  const wish = readOptions()
  const choice = chooseMailbox(wish, 'prepared')
  if (choice.outcome === 'failed') stop(choice.reason)
  const port = readPort(wish.port) ?? stop('--port must be a whole number from 1 to 65535')
  const secretFiles = await readSecretFiles(process.env)
  const signIn =
    choice.mailbox === 'gmail'
      ? readServerSettings(process.env, port, {
          wishedFinder: wish.finder,
          secretFiles,
          needsServer: wish['needs-server'],
        })
      : null
  if (signIn?.outcome === 'failed') stop(signIn.reason)
  giveKeyToLibraryOfClaude(process.env, secretFiles)
  if (!(await isPageBuilt(pageDirectory))) stop(PAGE_NOT_BUILT)
  if (signIn === null) await startWithoutSignIn(pageDirectory, port, choice.finder)
  else await startWithSignIn(pageDirectory, port, signIn.settings)
}
