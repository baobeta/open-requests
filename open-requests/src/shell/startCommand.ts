import { parseArgs } from 'node:util'
import { describeUnknownFinder, readFinderChoice } from '../core/finder.ts'
import { DEFAULT_PORT, describeStartFailure, LOCAL_ADDRESS, readPort } from '../core/localServer.ts'
import type { PageList } from '../core/pageList.ts'
import { checkMailbox } from './checkMailbox.ts'
import { createDraftStore, DRAFTS_FILE } from './draftStore.ts'
import { inventedMailbox } from './mailbox.ts'
import { readPageFiles } from './pageFiles.ts'
import { createPageServer, startServer } from './pageServer.ts'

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

const checkedMail = Promise.withResolvers<PageList>()
const { readDrafts } = createDraftStore(DRAFTS_FILE)
const server = createPageServer({
  pageFiles: await readPageFiles('dist'),
  list: checkedMail.promise,
  readDrafts,
  projectFiles: inventedMailbox.files,
  contacts: inventedMailbox.contacts,
  roles: inventedMailbox.roles,
})
const outcome = await startServer(server, port)
if (outcome !== 'started') stop(describeStartFailure(outcome, port))
console.log(`Open http://${LOCAL_ADDRESS}:${port}\nPress Control and C to stop`)

try {
  checkedMail.resolve(await checkMailbox(inventedMailbox, values.finder, console.log))
} catch (error) {
  stop(`The emails could not be checked: ${error instanceof Error ? error.message : String(error)}`)
}
