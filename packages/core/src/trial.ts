import { INVENTED_FIRM_DOMAIN, inventedPeople } from './case.ts'
import { HEALTH_PATH, READY_PATH } from './health.ts'
import { LOCAL_ADDRESS, MOST_REQUESTS_PER_MINUTE } from './localServer.ts'
import { countOf } from './wording.ts'

export const PROJECT_OF_THE_TRIAL = 'open-requests-trial'
export const VERSION_OF_THE_TRIAL = 'trial'

const HTTPS_PORT = 8443
export const PORT_OF_INVENTED_GOOGLE = 8090
export const ADDRESS_OF_THE_TRIAL = `https://localhost:${HTTPS_PORT}`

const { mia, tom } = inventedPeople

export const NAME_OF_DATABASE = 'open_requests'
export const USER_WHO_MAY_DO_EVERYTHING = 'open_requests'
export const USER_OF_THE_PROGRAMS = 'open_requests_program'
const FRONT_NETWORK = '10.213.48'

export type RandomOfTrial = {
  databasePassword: string
  programPassword: string
  clientSecret: string
  tokenKey: string
}

const writeDatabaseAddress = (user: string, password: string): string =>
  `postgres://${user}:${password}@database/${NAME_OF_DATABASE}?sslmode=verify-full&sslrootcert=/certificate/database.crt`

export const buildSecretsOfTrial = ({ databasePassword, programPassword, clientSecret, tokenKey }: RandomOfTrial) => ({
  'database-password': databasePassword,
  'database-url': writeDatabaseAddress(USER_WHO_MAY_DO_EVERYTHING, databasePassword),
  'program-password': programPassword,
  'program-database-url': writeDatabaseAddress(USER_OF_THE_PROGRAMS, programPassword),
  'google-client-secret': clientSecret,
  'token-key': tokenKey,
})

export const buildSettingsOfTrial = (folderOfSecrets: string): Record<string, string> => ({
  SECRETS_FOLDER: folderOfSecrets,
  VERSION: VERSION_OF_THE_TRIAL,
  PUBLIC_ADDRESS: ADDRESS_OF_THE_TRIAL,
  FRONT_NETWORK,
  HTTPS_ON: LOCAL_ADDRESS,
  HTTPS_PORT: String(HTTPS_PORT),
  INVENTED_GOOGLE_PORT: String(PORT_OF_INVENTED_GOOGLE),
  GOOGLE_CLIENT_ID: 'invented-client',
  SIGN_IN_ADDRESSES: [mia.address, tom.address].join(','),
  GMAIL_LABEL: 'Clients',
  FIRM_DOMAIN: INVENTED_FIRM_DOMAIN,
  CHECK_EVERY_MINUTES: '5',
})

export const TRIAL_RUNS_ALREADY =
  'The trial is there already, or its last start was cut off. Remove it first with: vp run trial-down'

export const TRIAL_DID_NOT_START =
  'The trial did not start. The lines above say why. Remove what is there with: vp run trial-down'

export const TRIAL_IS_READY = [
  `Open ${ADDRESS_OF_THE_TRIAL}`,
  'The browser warns once, because the certificate was made on this computer. That is expected here, and only here',
  `To let a new email arrive, open http://invented-google.localhost:${PORT_OF_INVENTED_GOOGLE}/arrivals. The page shows it within about 6 minutes`,
  'Nothing in this trial is real: the emails, the people, the Google and the secrets are invented',
  'Remove everything again with: vp run trial-down',
].join('\n')

export const TRIAL_IS_GONE = 'The trial is gone: its containers, its database and its secrets'

export const TRIAL_DOES_NOT_RUN = 'The trial does not run. Start it first with: vp run trial-up'
export const NO_EMAILS_AFTER_SIGN_IN = 'The worker did not read the emails after the sign-in'
export const NEW_EMAIL_NOT_FOUND = 'The worker did not find the new email'
export const VISITOR_DID_NOT_FINISH = 'An invented visitor did not finish'
export const A_NEW_EMAIL_ARRIVED =
  'A new email arrived. The next check of the worker finds it, which takes up to 6 minutes'

export const CHECKS_OF_THE_TRIAL = {
  health: `${HEALTH_PATH} answers 200`,
  ready: `${READY_PATH} answers 200`,
  page: 'the page is there',
  securityHeaders: 'the security headers pass the proxy',
  transportSecurity: 'localhost is not bound to https for a year',
  otherName: 'the page is not shown under another name',
  listNeedsSignIn: 'the list needs a sign-in',
  signInLeadsBack: 'the sign-in leads back to the page',
  sessionCookie: 'the session cookie is only for https and not for scripts',
  emailsRead: 'the worker read the emails, and the page lists the questions',
  mark: 'a mark is saved',
  newEmail: 'the worker found the new email',
  limitOfOneAddress: `one address gets ${MOST_REQUESTS_PER_MINUTE['sign-in']} sign-ins in a minute, also with invented headers`,
  limitOfAnotherAddress: 'another address behind the same proxy is not limited by that',
  neighbourOfProxy: 'a container that goes past the proxy cannot pretend to be other addresses',
  encryptedConnection: 'the user of the programs reads the database over an encrypted connection',
  plainConnection: 'the database refuses a connection without encryption',
  newUser: 'the user of the programs cannot make a new user in the database',
  newTable: 'the user of the programs cannot make a table',
  usersOfDatabase: 'the page and the worker use only that user',
  signOut: 'the sign-out ends the session',
  deletion: 'everything of a person can be deleted',
  listAfterDeletion: 'after that the list needs a sign-in again',
  stopInTime: 'page and worker end before Docker loses patience',
  goodEnd: 'page and worker end without an error',
  logs: 'no log of any container holds a secret, a cookie, a code, an address or a question',
  readyAfterStart: `${READY_PATH} answers 200 after the start`,
} as const

export const describeCheckOfTrial = (check: string, { isFine, seen }: { isFine: boolean; seen?: unknown }): string =>
  isFine ? `ok     ${check}` : `FAILED ${check}, but it was ${JSON.stringify(seen)}`

export const describeEndOfTrial = (failedCount: number): string =>
  failedCount === 0 ? 'The trial works' : `${countOf(failedCount, 'check')} failed`

export const countPerStatus = (statuses: number[]): Record<number, number> =>
  statuses.reduce<Record<number, number>>((counts, status) => ({ ...counts, [status]: (counts[status] ?? 0) + 1 }), {})

export const findLeakedTexts = (log: string, privateTexts: Record<string, string>): string[] =>
  Object.entries(privateTexts).flatMap(([name, text]) => (text !== '' && log.includes(text) ? [name] : []))
