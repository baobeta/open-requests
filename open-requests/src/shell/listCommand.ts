import { parseArgs } from 'node:util'
import { buildList } from '../core/list.ts'
import { reportList } from '../core/report.ts'
import { checkThreads } from './checkThreads.ts'
import { createFinder } from './finders.ts'
import { inventedMailbox } from './mailbox.ts'

const { values } = parseArgs({ options: { finder: { type: 'string', default: 'rules' } } })

const { projects, readNow, readThreads } = inventedMailbox
const results = await checkThreads(await readThreads(), createFinder(values.finder, () => {}))

console.log(reportList(buildList(results, projects, readNow())))
