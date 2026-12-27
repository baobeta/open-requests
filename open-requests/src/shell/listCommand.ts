import { parseArgs } from 'node:util'
import { buildList, type Project } from '../core/list.ts'
import { reportList } from '../core/report.ts'
import { readCaseSet } from './caseSets.ts'
import { checkThreads } from './checkThreads.ts'
import { createFinder } from './finders.ts'

const { values } = parseArgs({ options: { finder: { type: 'string', default: 'rules' } } })

const demoProjects: Project[] = ['Solar A', 'Storage C', 'Wind B'].map((name) => ({ name, otherNames: [] }))
const demoToday = new Date('2026-11-20T09:00:00Z')

const threads = readCaseSet('practice').map(({ thread }) => thread)
const results = await checkThreads(threads, createFinder(values.finder, () => {}))

console.log(reportList(buildList(results, demoProjects, demoToday)))
