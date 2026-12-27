import { parseArgs } from 'node:util'
import { demoProjects, demoToday } from '../cases/demo.ts'
import { buildList } from '../core/list.ts'
import { reportList } from '../core/report.ts'
import { readCaseSet } from './caseSets.ts'
import { checkThreads } from './checkThreads.ts'
import { createFinder } from './finders.ts'

const { values } = parseArgs({ options: { finder: { type: 'string', default: 'rules' } } })

const threads = readCaseSet('practice').map(({ thread }) => thread)
const results = await checkThreads(threads, createFinder(values.finder, () => {}))

console.log(reportList(buildList(results, demoProjects, demoToday)))
