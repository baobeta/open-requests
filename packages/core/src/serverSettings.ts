import { z } from 'zod'
import { findPriceOfModel, MODELS_WITH_PRICE, type AiFinder } from './aiSpending.ts'
import type { Failure } from './commandResult.ts'
import { chooseDatabase, CONTAINER_NEEDS_SERVER, expectServer } from './databaseChoice.ts'
import { readFinderChoice } from './finder.ts'
import { DAYS_OF_FETCHED_EMAILS, findLabelProblem } from './gmailFetch.ts'
import type { GoogleClient } from './gmailSignIn.ts'
import { PLACE_OF_INVENTED_GOOGLE, PROBLEM_OF_INVENTED_GOOGLE } from './inventedGoogle.ts'
import { LOCAL_ADDRESS, readPort } from './localServer.ts'
import { WORKER_NEEDS_SERVER } from './mailboxCheck.ts'
import { FREE_FINDER } from './mailboxChoice.ts'
import { fillInSecrets, SECRETS, type Environment, type ProblemOfSecret, type SecretFiles } from './secretFiles.ts'

export type ServerSettings = {
  client: GoogleClient
  publicAddress: string
  listenAddress: string
  tokenKey: string
  tokenKeyBefore: string | null
  signInAddresses: string[]
  label: string
  firmDomain: string | null
  checkEveryMinutes: number
  keepEmailsDays: number
  trustedProxies: string[]
  aiFinder: AiFinder | null
  inventedGoogle: string | null
}

export type WorkerSettings = Omit<
  ServerSettings,
  'publicAddress' | 'listenAddress' | 'firmDomain' | 'trustedProxies' | 'aiFinder'
>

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

const SECRETS_OF_THE_WORKER = SECRETS.filter((secret) => secret !== 'ANTHROPIC_API_KEY')

const PROBLEM_OF_PUBLIC_ADDRESS = `PUBLIC_ADDRESS must be a scheme, a host and a port and nothing else, for example https://requests.example. Only ${THIS_COMPUTER.join(' and ')} can have http`

const LOGGING_OF_GOOGLE = 'GOOGLE_SDK_NODE_LOGGING'

const PROBLEM_OF_LOGGING_OF_GOOGLE = `${LOGGING_OF_GOOGLE} must not be set, because the library of Google would then print the sign-in of every person`

const LOGGING_OF_CLAUDE = 'ANTHROPIC_LOG'

const PROBLEM_OF_LOGGING_OF_CLAUDE = `${LOGGING_OF_CLAUDE} must not be set, because the library of Claude would then print the emails of people`

const PROBLEM_OF_SIGN_IN_ADDRESSES = 'SIGN_IN_ADDRESSES must be email addresses and nothing else, separated by commas'

const PROBLEM_OF_FIRM_DOMAIN = 'FIRM_DOMAIN must be only the part after the @ of an email address'

const PROBLEM_OF_OPEN_TRIAL =
  'INVENTED_GOOGLE_ADDRESS can be set only while PUBLIC_ADDRESS is on this computer, because everybody can sign in as everybody there'

const DEFAULT_CHECK_EVERY_MINUTES = 15
const SHORTEST_TIME_BETWEEN_CHECKS_IN_MINUTES = 5
const LONGEST_TIME_BETWEEN_CHECKS_IN_MINUTES = 1440
const WHOLE_NUMBER = /^[1-9]\d*$/

const DEFAULT_KEEP_EMAILS_DAYS = 90
const FEWEST_DAYS_TO_KEEP_EMAILS = DAYS_OF_FETCHED_EMAILS + 1
const MOST_DAYS_TO_KEEP_EMAILS = 3650

const readWholeNumber = (text: string, lowest: number, highest: number): number | null => {
  const written = WHOLE_NUMBER.test(text) ? Number(text) : Number.NaN
  return written >= lowest && written <= highest ? written : null
}

const NAMES_OF_NETWORKS = ['loopback', 'linklocal', 'uniquelocal']
const SHORTEST_PREFIX_OF_A_NETWORK = 8

const PROBLEM_OF_TRUSTED_PROXY = `TRUSTED_PROXY must be the IP address or the network of your own proxy and nothing else, for example 10.0.0.7 or 10.0.0.0/16. Several are separated by commas. Also possible: ${NAMES_OF_NETWORKS.join(', ')}. A network cannot be larger than /${SHORTEST_PREFIX_OF_A_NETWORK}`

const ipAddressSchema = z.union([z.ipv4(), z.ipv6()])
const networkSchema = z.union([z.cidrv4(), z.cidrv6()])

const isSmallNetwork = (text: string): boolean =>
  networkSchema.safeParse(text).success && Number(text.split('/')[1]) >= SHORTEST_PREFIX_OF_A_NETWORK

const isProxy = (text: string): boolean =>
  NAMES_OF_NETWORKS.includes(text) || ipAddressSchema.safeParse(text).success || isSmallNetwork(text)

const EVERY_ADDRESS_OF_THIS_COMPUTER = '0.0.0.0'

const PROBLEM_OF_LISTEN_ADDRESS = `LISTEN_ADDRESS must be one IP address of this computer and nothing else, or ${EVERY_ADDRESS_OF_THIS_COMPUTER} for all of them. Without it, only programs on this computer can open the page`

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

type AiSettings = {
  needsClaude: boolean
  finder: string
  limitForPerson: string
  limitForEverybody: string
  hasCredential: boolean
}

const readAiFinder = ({
  needsClaude,
  finder,
  limitForPerson,
  limitForEverybody,
  hasCredential,
}: AiSettings): { aiFinder: AiFinder | null } | { problem: string } => {
  if (!needsClaude) return { aiFinder: null }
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

const MISSING = 'missing'

const requiredText = z.string({ error: MISSING })

const optionalText = z.string().default('')

const wholeNumber = (name: string, usual: number, lowest: number, highest: number) =>
  z
    .string()
    .default(String(usual))
    .transform((text) => readWholeNumber(text, lowest, highest))
    .pipe(z.number({ error: `${name} must be a whole number from ${lowest} to ${highest}` }))

const sharedSettings = {
  [LOGGING_OF_GOOGLE]: z.undefined({ error: PROBLEM_OF_LOGGING_OF_GOOGLE }).optional(),
  [LOGGING_OF_CLAUDE]: z.undefined({ error: PROBLEM_OF_LOGGING_OF_CLAUDE }).optional(),
  GOOGLE_CLIENT_ID: requiredText,
  GOOGLE_CLIENT_SECRET: requiredText,
  TOKEN_KEY: requiredText.regex(KEY_OF_32_BYTES, { error: describeWrongKey('TOKEN_KEY') }),
  TOKEN_KEY_BEFORE: z
    .string()
    .regex(KEY_OF_32_BYTES, { error: describeWrongKey('TOKEN_KEY_BEFORE') })
    .optional(),
  SIGN_IN_ADDRESSES: requiredText
    .transform(readList)
    .refine((addresses) => addresses.length > 0, { error: MISSING })
    .refine((addresses) => addresses.every((address) => EMAIL_ADDRESS.test(address)), {
      error: PROBLEM_OF_SIGN_IN_ADDRESSES,
    }),
  GMAIL_LABEL: requiredText.superRefine((label, context) => {
    const problem = findLabelProblem('GMAIL_LABEL', label)
    if (problem !== null) context.addIssue(problem)
  }),
  CHECK_EVERY_MINUTES: wholeNumber(
    'CHECK_EVERY_MINUTES',
    DEFAULT_CHECK_EVERY_MINUTES,
    SHORTEST_TIME_BETWEEN_CHECKS_IN_MINUTES,
    LONGEST_TIME_BETWEEN_CHECKS_IN_MINUTES,
  ),
  KEEP_EMAILS_DAYS: wholeNumber(
    'KEEP_EMAILS_DAYS',
    DEFAULT_KEEP_EMAILS_DAYS,
    FEWEST_DAYS_TO_KEEP_EMAILS,
    MOST_DAYS_TO_KEEP_EMAILS,
  ),
  INVENTED_GOOGLE_ADDRESS: z.string().regex(PLACE_OF_INVENTED_GOOGLE, { error: PROBLEM_OF_INVENTED_GOOGLE }).optional(),
}

const workerSchema = z.object(sharedSettings)

const pageSchema = z.object({
  PUBLIC_ADDRESS: z
    .string()
    .transform(readPublicAddress)
    .pipe(z.string({ error: PROBLEM_OF_PUBLIC_ADDRESS })),
  ...sharedSettings,
  FIRM_DOMAIN: optionalText
    .transform((domain) => domain.toLowerCase())
    .refine((domain) => domain === '' || WHOLE_DOMAIN.test(domain), { error: PROBLEM_OF_FIRM_DOMAIN }),
  TRUSTED_PROXY: optionalText
    .transform(readList)
    .refine((proxies) => proxies.every(isProxy), { error: PROBLEM_OF_TRUSTED_PROXY }),
  LISTEN_ADDRESS: z.union([z.ipv4(), z.ipv6()], { error: PROBLEM_OF_LISTEN_ADDRESS }).default(LOCAL_ADDRESS),
})

const isOnThisComputer = (publicAddress: string): boolean => {
  const [, , host = ''] = SCHEME_HOST_AND_PORT.exec(publicAddress) ?? []
  return THIS_COMPUTER.includes(host)
}

const readWritten = (environment: Environment): Environment =>
  Object.fromEntries(
    Object.entries(environment).flatMap(([name, text = '']) => (text.trim() === '' ? [] : [[name, text.trim()]])),
  )

const hasProblem = (problems: ProblemOfSecret[], name: string): boolean =>
  problems.some(({ secret }) => secret === name)

type OtherProblems = { secrets: ProblemOfSecret[]; others: (string | null)[] }

const describeProblems = (error: z.ZodError | undefined, { secrets, others }: OtherProblems): Failure => {
  const issues = error?.issues ?? []
  const missing = issues
    .filter(({ message }) => message === MISSING)
    .map(({ path }) => path.join('.'))
    .filter((name) => !hasProblem(secrets, name))
  const wrong = issues.filter(({ message }) => message !== MISSING).map(({ message }) => message)
  const problems = [
    missing.length === 0 ? null : describeMissing(missing),
    ...wrong,
    ...secrets.map(({ text }) => text),
    ...others,
  ]
  return { outcome: 'failed', reason: problems.filter((problem) => problem !== null).join('. ') }
}

const describeSharedSettings = (read: z.output<typeof workerSchema>): WorkerSettings => ({
  client: { clientId: read.GOOGLE_CLIENT_ID, clientSecret: read.GOOGLE_CLIENT_SECRET },
  tokenKey: read.TOKEN_KEY,
  tokenKeyBefore: read.TOKEN_KEY_BEFORE ?? null,
  signInAddresses: read.SIGN_IN_ADDRESSES,
  label: read.GMAIL_LABEL,
  checkEveryMinutes: read.CHECK_EVERY_MINUTES,
  keepEmailsDays: read.KEEP_EMAILS_DAYS,
  inventedGoogle: read.INVENTED_GOOGLE_ADDRESS ?? null,
})

const findDatabaseProblem = (environment: Environment, refusalWithoutServer: Failure | null): string | null => {
  const choice = chooseDatabase(environment)
  const decided = refusalWithoutServer === null ? choice : expectServer(choice, refusalWithoutServer)
  return decided.outcome === 'failed' ? decided.reason : null
}

type StartOfPage = { wishedFinder?: string | undefined; secretFiles?: SecretFiles; needsServer?: boolean }

export const readServerSettings = (
  environment: Environment,
  port: number,
  { wishedFinder, secretFiles = {}, needsServer = false }: StartOfPage = {},
): { outcome: 'read'; settings: ServerSettings } | Failure => {
  const filled = fillInSecrets(environment, secretFiles)
  const secrets = filled.problems
  const written = readWritten(filled.environment)
  const read = pageSchema.safeParse({ PUBLIC_ADDRESS: `http://${LOCAL_ADDRESS}:${port}`, ...written })
  const isOpenTrial =
    read.success && read.data.INVENTED_GOOGLE_ADDRESS !== undefined && !isOnThisComputer(read.data.PUBLIC_ADDRESS)
  const chosenFinder = readAiFinder({
    needsClaude: wishedFinder !== FREE_FINDER,
    finder: written.FINDER ?? '',
    limitForPerson: written.AI_LIMIT_PER_PERSON_AND_DAY ?? '',
    limitForEverybody: written.AI_LIMIT_PER_DAY ?? '',
    hasCredential: CREDENTIALS_OF_CLAUDE.some((name) => written[name] !== undefined || hasProblem(secrets, name)),
  })
  const databaseProblem = hasProblem(secrets, 'DATABASE_URL')
    ? null
    : findDatabaseProblem(written, needsServer ? CONTAINER_NEEDS_SERVER : null)
  if (!read.success || 'problem' in chosenFinder || databaseProblem !== null || isOpenTrial || secrets.length > 0)
    return describeProblems(read.error, {
      secrets,
      others: [
        'problem' in chosenFinder ? chosenFinder.problem : null,
        databaseProblem,
        isOpenTrial ? PROBLEM_OF_OPEN_TRIAL : null,
      ],
    })
  const { data } = read
  return {
    outcome: 'read',
    settings: {
      ...describeSharedSettings(data),
      publicAddress: data.PUBLIC_ADDRESS,
      listenAddress: data.LISTEN_ADDRESS,
      firmDomain: data.FIRM_DOMAIN || null,
      trustedProxies: data.TRUSTED_PROXY,
      aiFinder: chosenFinder.aiFinder,
    },
  }
}

export const readWorkerSettings = (
  environment: Environment,
  secretFiles: SecretFiles = {},
): { outcome: 'read'; settings: WorkerSettings } | Failure => {
  const filled = fillInSecrets(environment, secretFiles, SECRETS_OF_THE_WORKER)
  const secrets = filled.problems
  const written = readWritten(filled.environment)
  const read = workerSchema.safeParse(written)
  const databaseProblem = hasProblem(secrets, 'DATABASE_URL') ? null : findDatabaseProblem(written, WORKER_NEEDS_SERVER)
  return read.success && databaseProblem === null && secrets.length === 0
    ? { outcome: 'read', settings: describeSharedSettings(read.data) }
    : describeProblems(read.error, { secrets, others: [databaseProblem] })
}
