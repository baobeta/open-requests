import { reportCase } from '@open-requests/core/report'
import { readCaseSet } from './caseSets.ts'

const [setName = 'practice'] = process.argv.slice(2)

console.log(readCaseSet(setName).map(reportCase).join('\n\n'))
