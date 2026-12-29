import { SIGN_IN_PATH } from '@open-requests/core/localServer'
import {
  ADDRESS_OF_THE_TRIAL,
  countPerStatus,
  PROJECT_OF_THE_TRIAL,
  VERSION_OF_THE_TRIAL,
} from '@open-requests/core/trial'
import { askDocker, removeContainer, runDocker, waitUntil } from './docker.ts'

const FIRST_VISITOR = `${PROJECT_OF_THE_TRIAL}-visitor-1`
const SECOND_VISITOR = `${PROJECT_OF_THE_TRIAL}-visitor-2`
const MOST_REQUESTS_OF_ONE_VISITOR = 70
const LONGEST_VISIT_IN_MILLISECONDS = 30_000
const { host, hostname, port } = new URL(ADDRESS_OF_THE_TRIAL)

const writeVisit = (requestCount: number, staysAfterwards: boolean): string => `
const { request } = require('node:https')
const ask = (number) => new Promise((resolve, reject) => {
  const headers = { host: '${host}', 'x-forwarded-for': '203.0.113.' + number }
  const options = { host: 'proxy', port: ${port}, servername: '${hostname}', path: '${SIGN_IN_PATH}', headers, rejectUnauthorized: false }
  request(options, (response) => { response.resume(); resolve(response.statusCode) }).on('error', reject).end()
})
const visit = async () => {
  const statuses = []
  for (let number = 1; number <= ${requestCount}; number += 1) statuses.push(await ask(number))
  console.log(JSON.stringify(statuses))
  ${staysAfterwards ? 'setInterval(() => {}, 1000)' : ''}
}
visit()`

const describeContainer = (name: string): string[] => [
  '--name',
  name,
  '--network',
  `${PROJECT_OF_THE_TRIAL}_front`,
  `open-requests-server:${VERSION_OF_THE_TRIAL}`,
]

const readStatuses = (output: string): Record<number, number> => countPerStatus(JSON.parse(output) as number[])

export const visitFromTwoAddresses = async (): Promise<{
  first: Record<number, number>
  second: Record<number, number>
}> => {
  try {
    const visit = writeVisit(MOST_REQUESTS_OF_ONE_VISITOR, true)
    await askDocker(['run', '--detach', ...describeContainer(FIRST_VISITOR), '--eval', visit])
    const readFirst = async (): Promise<string> => (await runDocker(['logs', FIRST_VISITOR])).output
    await waitUntil(async () => (await readFirst()).includes(']'), {
      longestWait: LONGEST_VISIT_IN_MILLISECONDS,
      problem: 'The first visitor did not finish',
    })
    const second = await askDocker(['run', ...describeContainer(SECOND_VISITOR), '--eval', writeVisit(1, false)])
    return { first: readStatuses(await readFirst()), second: readStatuses(second) }
  } finally {
    await removeContainer(FIRST_VISITOR)
    await removeContainer(SECOND_VISITOR)
  }
}
