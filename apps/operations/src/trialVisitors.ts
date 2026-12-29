import { DEFAULT_PORT, SIGN_IN_PATH } from '@open-requests/core/localServer'
import {
  ADDRESS_OF_THE_TRIAL,
  countPerStatus,
  PROJECT_OF_THE_TRIAL,
  VISITOR_DID_NOT_FINISH,
  VERSION_OF_THE_TRIAL,
} from '@open-requests/core/trial'
import { askDocker, removeContainer, runDocker, waitUntil } from './docker.ts'

const FIRST_VISITOR = `${PROJECT_OF_THE_TRIAL}-visitor-1`
const SECOND_VISITOR = `${PROJECT_OF_THE_TRIAL}-visitor-2`
const NEIGHBOUR_OF_PROXY = `${PROJECT_OF_THE_TRIAL}-neighbour`
const MOST_REQUESTS_OF_ONE_VISITOR = 70
const LONGEST_VISIT_IN_MILLISECONDS = 30_000
const { host, hostname, port } = new URL(ADDRESS_OF_THE_TRIAL)
const PROXY = { protocol: 'https', host: 'proxy', port }
const PAGE_WITHOUT_PROXY = { protocol: 'http', host: 'server', port: DEFAULT_PORT }

type Visit = { goesTo: typeof PAGE_WITHOUT_PROXY | typeof PROXY; requestCount: number; staysAfterwards?: boolean }

const writeVisit = ({ goesTo, requestCount, staysAfterwards = false }: Visit): string => `
const { request } = require('node:${goesTo.protocol}')
const ask = (number) => new Promise((resolve, reject) => {
  const headers = { host: '${host}', 'x-forwarded-for': '203.0.113.' + number }
  const options = { host: '${goesTo.host}', port: ${goesTo.port}, servername: '${hostname}', path: '${SIGN_IN_PATH}', headers, rejectUnauthorized: false }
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

const visitAndStay = async (name: string, goesTo: Visit['goesTo']): Promise<Record<number, number>> => {
  const visit = writeVisit({ goesTo, requestCount: MOST_REQUESTS_OF_ONE_VISITOR, staysAfterwards: true })
  await askDocker(['run', '--detach', ...describeContainer(name), '--eval', visit])
  const readPrinted = async (): Promise<string> => (await runDocker(['logs', name])).output
  await waitUntil(async () => (await readPrinted()).includes(']'), {
    longestWait: LONGEST_VISIT_IN_MILLISECONDS,
    problem: VISITOR_DID_NOT_FINISH,
  })
  return readStatuses(await readPrinted())
}

export type VisitsOfTrial = Record<'neighbour' | 'first' | 'second', Record<number, number>>

export const visitFromThreeAddresses = async (): Promise<VisitsOfTrial> => {
  try {
    const neighbour = await visitAndStay(NEIGHBOUR_OF_PROXY, PAGE_WITHOUT_PROXY)
    const first = await visitAndStay(FIRST_VISITOR, PROXY)
    const visitOfSecond = writeVisit({ goesTo: PROXY, requestCount: 1 })
    const second = await askDocker(['run', ...describeContainer(SECOND_VISITOR), '--eval', visitOfSecond])
    return { neighbour, first, second: readStatuses(second) }
  } finally {
    for (const name of [NEIGHBOUR_OF_PROXY, FIRST_VISITOR, SECOND_VISITOR]) await removeContainer(name)
  }
}
