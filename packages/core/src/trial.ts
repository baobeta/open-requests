import { INVENTED_FIRM_DOMAIN, inventedPeople } from './case.ts'
import { LOCAL_ADDRESS } from './localServer.ts'

export const PROJECT_OF_THE_TRIAL = 'open-requests-trial'
export const VERSION_OF_THE_TRIAL = 'trial'

const HTTPS_PORT = 8443
export const PORT_OF_INVENTED_GOOGLE = 8090
export const ADDRESS_OF_THE_TRIAL = `https://localhost:${HTTPS_PORT}`

const { mia, tom } = inventedPeople

const NAME_OF_DATABASE = 'open_requests'

export type RandomOfTrial = { databasePassword: string; clientSecret: string; tokenKey: string }

export const buildSecretsOfTrial = ({ databasePassword, clientSecret, tokenKey }: RandomOfTrial) => ({
  'database-password': databasePassword,
  'database-url': `postgres://${NAME_OF_DATABASE}:${databasePassword}@database/${NAME_OF_DATABASE}?sslmode=verify-full&sslrootcert=/certificate/database.crt`,
  'google-client-secret': clientSecret,
  'token-key': tokenKey,
})

export const buildSettingsOfTrial = (folderOfSecrets: string): Record<string, string> => ({
  SECRETS_FOLDER: folderOfSecrets,
  VERSION: VERSION_OF_THE_TRIAL,
  PUBLIC_ADDRESS: ADDRESS_OF_THE_TRIAL,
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

export const countPerStatus = (statuses: number[]): Record<number, number> =>
  statuses.reduce<Record<number, number>>((counts, status) => ({ ...counts, [status]: (counts[status] ?? 0) + 1 }), {})

export const findLeakedTexts = (log: string, privateTexts: Record<string, string>): string[] =>
  Object.entries(privateTexts).flatMap(([name, text]) => (text !== '' && log.includes(text) ? [name] : []))
