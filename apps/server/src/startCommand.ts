import { setTimeout as pause } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import type { FastifyInstance } from 'fastify'
import {
  DEFAULT_PORT,
  describeStartFailure,
  LOCAL_ADDRESS,
  PAGE_NOT_BUILT,
  readPort,
} from '@open-requests/core/localServer'
import { chooseMailbox, DEFAULT_MAILBOX } from '@open-requests/core/mailboxChoice'
import type { PageList } from '@open-requests/core/pageList'
import { readServerSettings, type ServerSettings } from '@open-requests/core/serverSettings'
import { createGmailReader, createGoogleSignIn } from '@open-requests/gmail/googleClient'
import { checkMailbox } from '@open-requests/mailbox/checkMailbox'
import { inventedMailbox } from '@open-requests/mailbox/mailbox'
import { openPeople, openStore } from '@open-requests/store/openStore'
import { PAGE_DIRECTORY } from './pageFolder.ts'
import { createPageServer, createPageServerWithSignIn, isPageBuilt, startServer } from './pageServer.ts'

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const { values } = parseArgs({
  options: {
    mailbox: { type: 'string', default: DEFAULT_MAILBOX },
    finder: { type: 'string' },
    port: { type: 'string', default: String(DEFAULT_PORT) },
  },
})

const choice = chooseMailbox(values, 'prepared')
if (choice.outcome === 'failed') stop(choice.reason)
const port = readPort(values.port) ?? stop('--port must be a whole number from 1 to 65535')

const signIn = choice.mailbox === 'gmail' ? readServerSettings(process.env, port) : null
if (signIn?.outcome === 'failed') stop(signIn.reason)

if (!(await isPageBuilt(PAGE_DIRECTORY))) stop(PAGE_NOT_BUILT)

const readCurrentTime = (): Date => new Date()

const startOrStop = async (server: FastifyInstance, address: string): Promise<void> => {
  const start = await startServer(server, port)
  if (start.outcome === 'failed') stop(describeStartFailure(start.reason, port))
  console.log(`Open ${address}\nPress Control and C to stop`)
}

const startWithSignIn = async (settings: ServerSettings): Promise<void> => {
  const opened = openPeople(process.env)
  if (opened.outcome === 'failed') stop(opened.reason)
  const server = createPageServerWithSignIn({
    pageDirectory: PAGE_DIRECTORY,
    readCurrentTime,
    reportFailure: console.error,
    settings,
    google: createGoogleSignIn(settings),
    people: opened.people,
    createReader: (refreshToken) => createGmailReader(settings.client, refreshToken),
    pause,
  })
  await startOrStop(server, settings.publicAddress)
}

const startWithoutSignIn = async (finder: string): Promise<void> => {
  const storage = openStore(process.env, 'invented')
  if (storage.outcome === 'failed') stop(storage.reason)
  const { store } = storage
  const checkedMail = Promise.withResolvers<PageList>()
  const server = createPageServer({
    pageDirectory: PAGE_DIRECTORY,
    list: checkedMail.promise,
    readDrafts: store.readDrafts,
    marks: store,
    readCurrentTime,
    projectFiles: inventedMailbox.files,
    contacts: inventedMailbox.contacts,
    roles: inventedMailbox.roles,
    reportFailure: console.error,
  })
  await startOrStop(server, `http://${LOCAL_ADDRESS}:${port}`)
  try {
    const checked = await checkMailbox(inventedMailbox, finder, { store, readCurrentTime, log: console.log })
    if (checked.outcome === 'failed') throw new Error(checked.reason)
    checkedMail.resolve(checked.list)
  } catch (error) {
    stop(`The emails could not be checked: ${error instanceof Error ? error.message : String(error)}`)
  }
}

if (signIn === null) await startWithoutSignIn(choice.finder)
else await startWithSignIn(signIn.settings)
