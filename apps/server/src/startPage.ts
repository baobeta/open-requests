import { parseArgs } from 'node:util'
import type { FastifyInstance } from 'fastify'
import { describeFinderOfPeople } from '@open-requests/core/aiSpending'
import type { Failure } from '@open-requests/core/commandResult'
import {
  DEFAULT_PORT,
  describeStartFailure,
  LOCAL_ADDRESS,
  PAGE_NOT_BUILT,
  readPort,
} from '@open-requests/core/localServer'
import { chooseMailbox, DEFAULT_MAILBOX } from '@open-requests/core/mailboxChoice'
import { findOldDatabase, type MigrationState } from '@open-requests/core/migrations'
import type { PageList } from '@open-requests/core/pageList'
import { readServerSettings, type ServerSettings } from '@open-requests/core/serverSettings'
import { createGmailReader, createGoogleSignIn } from '@open-requests/gmail/googleClient'
import { checkMailbox } from '@open-requests/mailbox/checkMailbox'
import { inventedMailbox } from '@open-requests/mailbox/mailbox'
import { openPeople, openStore } from '@open-requests/store/openStore'
import { stopOnSignal } from '@open-requests/sync/stopOnSignal'
import { readTokenKeyFile } from '@open-requests/sync/tokenKeyFile'
import { createPageServer, isPageBuilt, startServer } from './pageServer.ts'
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
    },
  }).values

type OpenedStorage = { isFolder: boolean; readState: () => Promise<MigrationState | Failure> }

const stopOnOldDatabase = async ({ isFolder, readState }: OpenedStorage): Promise<void> => {
  if (isFolder) return
  const oldDatabase = findOldDatabase(await readState())
  if (oldDatabase !== null) stop(oldDatabase.reason)
}

const readCurrentTime = (): Date => new Date()

const startOrStop = async (server: FastifyInstance, port: number, address: string): Promise<void> => {
  const start = await startServer(server, port)
  if (start.outcome === 'failed') stop(describeStartFailure(start.reason, port))
  console.log(`Open ${address}\nPress Control and C to stop`)
}

const startWithSignIn = async (pageDirectory: string, port: number, settings: ServerSettings): Promise<void> => {
  const opened = openPeople(process.env)
  if (opened.outcome === 'failed') stop(opened.reason)
  await stopOnOldDatabase(opened)
  const page = openPageWithChecks({
    pageDirectory,
    settings,
    google: createGoogleSignIn(settings),
    createReader: (refreshToken) => createGmailReader(settings.client, refreshToken),
    opened,
    longestPause: LONGEST_PAUSE_OF_CHECKS_IN_MILLISECONDS,
    report: console.error,
  })
  await startOrStop(page.server, port, settings.publicAddress)
  const missingProgram = page.startChecks()
  if (missingProgram !== null) console.log(missingProgram)
  console.log(describeFinderOfPeople(settings.aiFinder))
  stopOnSignal(page.stop)
}

const startWithoutSignIn = async (pageDirectory: string, port: number, finder: string): Promise<void> => {
  const storage = openStore(process.env, 'invented')
  if (storage.outcome === 'failed') stop(storage.reason)
  await stopOnOldDatabase(storage)
  const { store } = storage
  const checkedMail = Promise.withResolvers<PageList>()
  const server = createPageServer({
    pageDirectory,
    list: checkedMail.promise,
    readDrafts: store.readDrafts,
    marks: store,
    readCurrentTime,
    projectFiles: inventedMailbox.files,
    contacts: inventedMailbox.contacts,
    roles: inventedMailbox.roles,
    reportFailure: console.error,
  })
  await startOrStop(server, port, `http://${LOCAL_ADDRESS}:${port}`)
  try {
    const checked = await checkMailbox(inventedMailbox, finder, {
      store,
      readCurrentTime,
      log: console.log,
      reportFailure: console.error,
    })
    if (checked.outcome === 'failed') throw new Error(checked.reason)
    checkedMail.resolve(checked.list)
  } catch (error) {
    stop(`The emails could not be checked: ${error instanceof Error ? error.message : String(error)}`)
  }
}

export const startPage = async (pageDirectory: string): Promise<void> => {
  const wish = readOptions()
  const choice = chooseMailbox(wish, 'prepared')
  if (choice.outcome === 'failed') stop(choice.reason)
  const port = readPort(wish.port) ?? stop('--port must be a whole number from 1 to 65535')
  const signIn =
    choice.mailbox === 'gmail'
      ? readServerSettings(process.env, port, {
          wishedFinder: wish.finder,
          tokenKeyFile: await readTokenKeyFile(process.env),
        })
      : null
  if (signIn?.outcome === 'failed') stop(signIn.reason)
  if (!(await isPageBuilt(pageDirectory))) stop(PAGE_NOT_BUILT)
  if (signIn === null) await startWithoutSignIn(pageDirectory, port, choice.finder)
  else await startWithSignIn(pageDirectory, port, signIn.settings)
}
