import { parseArgs } from 'node:util'
import { describeUnknownFinder, readFinderChoice, type FinderChoice } from '../core/finder.ts'
import { DEFAULT_PORT, describeStartFailure, LOCAL_ADDRESS, readPort } from '../core/localServer.ts'
import { buildPageList, type PageList } from '../core/pageList.ts'
import { checkThreads } from './checkThreads.ts'
import { createFinder, type TokensUsed } from './finders.ts'
import { inventedMailbox } from './mailbox.ts'
import { readPageFiles } from './pageFiles.ts'
import { createPageServer, startServer } from './pageServer.ts'

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const checkMail = async (finder: FinderChoice, finderName: string): Promise<PageList> => {
  const tokens: TokensUsed = { input: 0, output: 0 }
  const findQuestions = createFinder(finderName, ({ input, output }) => {
    tokens.input += input
    tokens.output += output
  })
  const { name: mailboxName, projects, readNow, readThreads } = inventedMailbox
  const threads = await readThreads()
  console.log(`Checking ${threads.length} threads of ${mailboxName}`)
  const list = buildPageList(await checkThreads(threads, findQuestions), {
    finder,
    mailboxName,
    projects,
    now: readNow(),
  })
  console.log(`Finder: ${list.finder.name}\nOpen questions: ${list.items.length}\nThreads not checked: ${list.notChecked.length}`)
  if (finder.kind === 'claude') console.log(`Tokens: ${tokens.input} in, ${tokens.output} out`)
  return list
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
const outcome = await startServer(createPageServer(await readPageFiles('dist'), checkedMail.promise), port)
if (outcome !== 'started') stop(describeStartFailure(outcome, port))
console.log(`Open http://${LOCAL_ADDRESS}:${port}\nPress Control and C to stop`)

try {
  checkedMail.resolve(await checkMail(finder, values.finder))
} catch (error) {
  stop(`The emails could not be checked: ${error instanceof Error ? error.message : String(error)}`)
}
