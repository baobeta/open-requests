import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import {
  DEFAULT_PORT,
  describeStartFailure,
  LOCAL_ADDRESS,
  PAGE_NOT_BUILT,
  readPort,
} from '@open-requests/core/localServer'
import { chooseMailbox, DEFAULT_MAILBOX } from '@open-requests/core/mailboxChoice'
import type { PageList } from '@open-requests/core/pageList'
import { checkMailbox } from '@open-requests/mailbox/checkMailbox'
import { openMailbox } from '@open-requests/mailbox/fetchedMailbox'
import { openStore } from '@open-requests/store/openStore'
import { createPageServer, isPageBuilt, startServer } from './pageServer.ts'

const PAGE_DIRECTORY = fileURLToPath(new URL('../../web/dist', import.meta.url))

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

if (!(await isPageBuilt(PAGE_DIRECTORY))) stop(PAGE_NOT_BUILT)

const storage = openStore(process.env, choice.mailbox)
if (storage.outcome === 'failed') stop(storage.reason)
const { store } = storage

const opened = await openMailbox(choice.mailbox, store)
if (opened.outcome === 'failed') stop(opened.reason)
const { mailbox } = opened

const readCurrentTime = (): Date => new Date()
const checkedMail = Promise.withResolvers<PageList>()
const server = createPageServer({
  pageDirectory: PAGE_DIRECTORY,
  list: checkedMail.promise,
  readDrafts: store.readDrafts,
  marks: store,
  readCurrentTime,
  projectFiles: mailbox.files,
  contacts: mailbox.contacts,
  roles: mailbox.roles,
  reportFailure: console.error,
})
const start = await startServer(server, port)
if (start.outcome === 'failed') stop(describeStartFailure(start.reason, port))
console.log(`Open http://${LOCAL_ADDRESS}:${port}\nPress Control and C to stop`)

try {
  const checked = await checkMailbox(mailbox, choice.finder, { store, readCurrentTime, log: console.log })
  if (checked.outcome === 'failed') throw new Error(checked.reason)
  checkedMail.resolve(checked.list)
} catch (error) {
  stop(`The emails could not be checked: ${error instanceof Error ? error.message : String(error)}`)
}
