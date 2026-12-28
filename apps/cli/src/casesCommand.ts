import { reportCase } from '@open-requests/core/report'
import { readCaseSet } from '@open-requests/mailbox/caseSets'

const [setName = 'practice'] = process.argv.slice(2)

console.log(readCaseSet(setName).map(reportCase).join('\n\n'))
