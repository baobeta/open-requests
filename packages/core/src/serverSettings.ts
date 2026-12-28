import { findPriceOfModel, MODELS_WITH_PRICE, type AiFinder } from './aiSpending.ts'
import type { Failure } from './commandResult.ts'
import { readFinderChoice } from './finder.ts'
import { findLabelProblem } from './gmailFetch.ts'
import type { GoogleClient } from './gmailSignIn.ts'
import { LOCAL_ADDRESS, readPort } from './localServer.ts'
import { FREE_FINDER } from './mailboxChoice.ts'

export type ServerSettings = {
  client: GoogleClient
  publicAddress: string
  tokenKey: string
  tokenKeyBefore: string | null
  signInAddresses: string[]
  label: string
  firmDomain: string | null
  checkEveryMinutes: number
  aiFinder: AiFinder | null
}

type Environment = Record<string, string | undefined>

const REQUIRED_SETTINGS = [
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'TOKEN_KEY',
  'SIGN_IN_ADDRESSES',
  'GMAIL_LABEL',
] as const

const DOMAIN_PART = '[a-z0-9](?:[a-z0-9-]*[a-z0-9])?'
const DOMAIN = `(?:${DOMAIN_PART}\\.)+${DOMAIN_PART}`
const WHOLE_DOMAIN = new RegExp(`^${DOMAIN}$`)
const EMAIL_ADDRESS = new RegExp(`^[^\\s@,;<>()"]+@${DOMAIN}$`)
const SCHEME_HOST_AND_PORT = new RegExp(`^(https?)://(localhost|${DOMAIN})(?::(\\d+))?$`)
const THIS_COMPUTER = ['localhost', LOCAL_ADDRESS]
const USUAL_PORTS: Record<string, number> = { http: 80, https: 443 }
const KEY_OF_32_BYTES = /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/

const describeWrongKey = (name: string): string =>
  `${name} must be 32 random bytes as base64. Make one with: openssl rand -base64 32`

const PROBLEM_OF_PUBLIC_ADDRESS = `PUBLIC_ADDRESS must be a scheme, a host and a port and nothing else, for example https://requests.example. Only ${THIS_COMPUTER.join(' and ')} can have http`

const LOGGING_OF_GOOGLE = 'GOOGLE_SDK_NODE_LOGGING'

const PROBLEM_OF_LOGGING_OF_GOOGLE = `${LOGGING_OF_GOOGLE} must not be set, because the library of Google would then print the sign-in of every person`

const LOGGING_OF_CLAUDE = 'ANTHROPIC_LOG'

const PROBLEM_OF_LOGGING_OF_CLAUDE = `${LOGGING_OF_CLAUDE} must not be set, because the library of Claude would then print the emails of people`

const PROBLEM_OF_SIGN_IN_ADDRESSES = 'SIGN_IN_ADDRESSES must be email addresses and nothing else, separated by commas'

const PROBLEM_OF_FIRM_DOMAIN = 'FIRM_DOMAIN must be only the part after the @ of an email address'

const DEFAULT_CHECK_EVERY_MINUTES = 15
const SHORTEST_TIME_BETWEEN_CHECKS_IN_MINUTES = 5
const LONGEST_TIME_BETWEEN_CHECKS_IN_MINUTES = 1440
const WHOLE_NUMBER = /^[1-9]\d*$/

const PROBLEM_OF_CHECK_EVERY_MINUTES = `CHECK_EVERY_MINUTES must be a whole number from ${SHORTEST_TIME_BETWEEN_CHECKS_IN_MINUTES} to ${LONGEST_TIME_BETWEEN_CHECKS_IN_MINUTES}`

const readWholeNumber = (text: string, lowest: number, highest: number): number | null => {
  const written = WHOLE_NUMBER.test(text) ? Number(text) : Number.NaN
  return written >= lowest && written <= highest ? written : null
}

const readMinutesBetweenChecks = (text: string): number | null =>
  readWholeNumber(text, SHORTEST_TIME_BETWEEN_CHECKS_IN_MINUTES, LONGEST_TIME_BETWEEN_CHECKS_IN_MINUTES)

const LOWEST_AI_LIMIT_IN_CENTS = 1
const HIGHEST_AI_LIMIT_FOR_A_PERSON_IN_CENTS = 1_000
const HIGHEST_AI_LIMIT_FOR_EVERYBODY_IN_CENTS = 10_000

const describeWrongAiLimit = (name: string, highest: number): string =>
  `${name} must be a whole number of US cents from ${LOWEST_AI_LIMIT_IN_CENTS} to ${highest}`

const PROBLEM_OF_AI_LIMIT_FOR_A_PERSON = describeWrongAiLimit(
  'AI_LIMIT_PER_PERSON_AND_DAY',
  HIGHEST_AI_LIMIT_FOR_A_PERSON_IN_CENTS,
)

const PROBLEM_OF_AI_LIMIT_FOR_EVERYBODY = describeWrongAiLimit(
  'AI_LIMIT_PER_DAY',
  HIGHEST_AI_LIMIT_FOR_EVERYBODY_IN_CENTS,
)

const PROBLEM_OF_MISSING_AI_LIMIT =
  'A Claude model in FINDER costs money, so it needs AI_LIMIT_PER_PERSON_AND_DAY and AI_LIMIT_PER_DAY'

const PROBLEM_OF_PRICE = `The price of the model in FINDER is not known, so no limit could work. Use ${MODELS_WITH_PRICE.join(', ')}`

const CREDENTIALS_OF_CLAUDE = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN']

const PROBLEM_OF_MISSING_CREDENTIAL = 'A Claude model in FINDER needs ANTHROPIC_API_KEY, and it is not set'

const PROBLEM_OF_FINDER = 'FINDER must be rules or the name of a Claude model'

type AiSettings = { finder: string; limitForPerson: string; limitForEverybody: string; hasCredential: boolean }

const readAiFinder = ({
  finder,
  limitForPerson,
  limitForEverybody,
  hasCredential,
}: AiSettings): { aiFinder: AiFinder | null } | { problem: string } => {
  const { kind } = readFinderChoice(finder)
  if (finder !== '' && kind !== 'rules' && kind !== 'claude') return { problem: PROBLEM_OF_FINDER }
  const centsPerPersonAndDay = readWholeNumber(
    limitForPerson,
    LOWEST_AI_LIMIT_IN_CENTS,
    HIGHEST_AI_LIMIT_FOR_A_PERSON_IN_CENTS,
  )
  const centsPerDay = readWholeNumber(
    limitForEverybody,
    LOWEST_AI_LIMIT_IN_CENTS,
    HIGHEST_AI_LIMIT_FOR_EVERYBODY_IN_CENTS,
  )
  if (limitForPerson !== '' && centsPerPersonAndDay === null) return { problem: PROBLEM_OF_AI_LIMIT_FOR_A_PERSON }
  if (limitForEverybody !== '' && centsPerDay === null) return { problem: PROBLEM_OF_AI_LIMIT_FOR_EVERYBODY }
  if (kind !== 'claude') return { aiFinder: null }
  const price = findPriceOfModel(finder)
  if (price === null) return { problem: PROBLEM_OF_PRICE }
  if (centsPerPersonAndDay === null || centsPerDay === null) return { problem: PROBLEM_OF_MISSING_AI_LIMIT }
  return hasCredential
    ? { aiFinder: { finder, price, centsPerPersonAndDay, centsPerDay } }
    : { problem: PROBLEM_OF_MISSING_CREDENTIAL }
}

const readList = (text: string): string[] =>
  text
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry !== '')

const readPublicAddress = (text: string): string | null => {
  const [, scheme = '', host = '', writtenPort] = SCHEME_HOST_AND_PORT.exec(text.toLowerCase()) ?? []
  if (host === '' || (scheme === 'http' && !THIS_COMPUTER.includes(host))) return null
  if (writtenPort === undefined) return `${scheme}://${host}`
  const port = readPort(writtenPort)
  if (port === null) return null
  return port === USUAL_PORTS[scheme] ? `${scheme}://${host}` : `${scheme}://${host}:${port}`
}

const joinNames = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

const describeMissing = (names: string[]): string =>
  `${joinNames(names)} ${names.length === 1 ? 'is' : 'are'} missing. Put the settings into the .env file, as the README explains`

export const readServerSettings = (
  environment: Environment,
  port: number,
  wishedFinder?: string,
): { outcome: 'read'; settings: ServerSettings } | Failure => {
  const read = (name: string): string => environment[name]?.trim() ?? ''
  const signInAddresses = readList(read('SIGN_IN_ADDRESSES'))
  const missing = REQUIRED_SETTINGS.filter(
    (name) => read(name) === '' || (name === 'SIGN_IN_ADDRESSES' && signInAddresses.length === 0),
  )
  if (missing.length > 0) return { outcome: 'failed', reason: describeMissing(missing) }

  const publicAddress = readPublicAddress(read('PUBLIC_ADDRESS') || `http://${LOCAL_ADDRESS}:${port}`)
  const tokenKey = read('TOKEN_KEY')
  const tokenKeyBefore = read('TOKEN_KEY_BEFORE') || null
  const label = read('GMAIL_LABEL')
  const firmDomain = read('FIRM_DOMAIN').toLowerCase() || null
  const checkEveryMinutes = readMinutesBetweenChecks(read('CHECK_EVERY_MINUTES') || String(DEFAULT_CHECK_EVERY_MINUTES))
  const isFreeFinderWished = wishedFinder === FREE_FINDER
  const chosenFinder = readAiFinder({
    finder: read('FINDER'),
    limitForPerson: read('AI_LIMIT_PER_PERSON_AND_DAY'),
    limitForEverybody: read('AI_LIMIT_PER_DAY'),
    hasCredential: isFreeFinderWished || CREDENTIALS_OF_CLAUDE.some((name) => read(name) !== ''),
  })
  const problems = [
    read(LOGGING_OF_GOOGLE) === '' ? null : PROBLEM_OF_LOGGING_OF_GOOGLE,
    read(LOGGING_OF_CLAUDE) === '' ? null : PROBLEM_OF_LOGGING_OF_CLAUDE,
    publicAddress === null ? PROBLEM_OF_PUBLIC_ADDRESS : null,
    KEY_OF_32_BYTES.test(tokenKey) ? null : describeWrongKey('TOKEN_KEY'),
    tokenKeyBefore === null || KEY_OF_32_BYTES.test(tokenKeyBefore) ? null : describeWrongKey('TOKEN_KEY_BEFORE'),
    signInAddresses.every((address) => EMAIL_ADDRESS.test(address)) ? null : PROBLEM_OF_SIGN_IN_ADDRESSES,
    findLabelProblem('GMAIL_LABEL', label),
    firmDomain === null || WHOLE_DOMAIN.test(firmDomain) ? null : PROBLEM_OF_FIRM_DOMAIN,
    checkEveryMinutes === null ? PROBLEM_OF_CHECK_EVERY_MINUTES : null,
    'problem' in chosenFinder ? chosenFinder.problem : null,
  ].filter((problem) => problem !== null)
  if (publicAddress === null || checkEveryMinutes === null || 'problem' in chosenFinder || problems.length > 0)
    return { outcome: 'failed', reason: problems.join('. ') }

  return {
    outcome: 'read',
    settings: {
      client: { clientId: read('GOOGLE_CLIENT_ID'), clientSecret: read('GOOGLE_CLIENT_SECRET') },
      publicAddress,
      tokenKey,
      tokenKeyBefore,
      signInAddresses,
      label,
      firmDomain,
      checkEveryMinutes,
      aiFinder: isFreeFinderWished ? null : chosenFinder.aiFinder,
    },
  }
}
