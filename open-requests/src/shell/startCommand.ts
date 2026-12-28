import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { describeUnknownFinder, readFinderChoice } from '../core/finder.ts'
import { DEFAULT_PORT, describeStartFailure, LOCAL_ADDRESS, PAGE_NOT_BUILT, readPort } from '../core/localServer.ts'
import type { PageList } from '../core/pageList.ts'
import { checkMailbox } from './checkMailbox.ts'
import { createDraftStore, DRAFTS_FILE } from './draftStore.ts'
import { inventedMailbox } from './mailbox.ts'
import { createPageServer, isPageBuilt, startServer } from './pageServer.ts'

const PAGE_DIRECTORY = fileURLToPath(new URL('../../dist', import.meta.url))

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const { values } = parseArgs({
  options: {
    finder: { type: 'string', default: 'prepared' },
    port: { type: 'string', default: String(DEFAULT_PORT) },
  },
})

const finder = readFinderChoice(values.finder)
if (finder.kind === 'unknown') stop(describeUnknownFinder(finder))
const port = readPort(values.port) ?? stop('--port must be a whole number from 1 to 65535')

if (!(await isPageBuilt(PAGE_DIRECTORY))) stop(PAGE_NOT_BUILT)

const checkedMail = Promise.withResolvers<PageList>()
const { readDrafts } = createDraftStore(DRAFTS_FILE)
const server = createPageServer({
  pageDirectory: PAGE_DIRECTORY,
  list: checkedMail.promise,
  readDrafts,
  projectFiles: inventedMailbox.files,
  contacts: inventedMailbox.contacts,
  roles: inventedMailbox.roles,
  reportFailure: console.error,
})
const outcome = await startServer(server, port)
if (outcome !== 'started') stop(describeStartFailure(outcome, port))
console.log(`Open http://${LOCAL_ADDRESS}:${port}\nPress Control and C to stop`)

try {
  checkedMail.resolve(await checkMailbox(inventedMailbox, values.finder, console.log))
} catch (error) {
  stop(`The emails could not be checked: ${error instanceof Error ? error.message : String(error)}`)
}
