import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { FastifyBaseLogger, FastifyInstance } from 'fastify'
import { INVENTED_FIRM_DOMAIN } from '@open-requests/core/case'
import type { Failure } from '@open-requests/core/commandResult'
import { LOCAL_ADDRESS } from '@open-requests/core/localServer'
import { readServerSettings, type ServerSettings } from '@open-requests/core/serverSettings'
import { createGmailReader, createGoogleSignIn } from '@open-requests/gmail/googleClient'
import { openPeople } from '@open-requests/store/openStore'
import { openPageWithChecks } from './pageWithChecks.ts'
import { PEOPLE_OF_THE_TRIAL, startTrialGoogle } from './trialGoogle.ts'

export type Trial = {
  server: FastifyInstance
  address: string
  newEmailsAddress: string
  databaseFolder: string
  close: () => Promise<void>
}

type TrialChoice = { port: number; checkEveryMinutes: number }

export const TRIAL_PORT = 4312

const LONGEST_PAUSE_OF_CHECKS_IN_MILLISECONDS = 5_000
const DEFAULT_CHOICE: TrialChoice = { port: TRIAL_PORT, checkEveryMinutes: 1 }
const KEY_LENGTH_IN_BYTES = 32
const INVENTED_CLIENT = { clientId: 'invented-client', clientSecret: 'invented-secret' }
const expectNoFailure = <Read extends { outcome: string }>(read: Read | Failure): Read => {
  if (read.outcome === 'failed') throw new Error((read as Failure).reason)
  return read as Read
}

const readInventedSettings = ({ port, checkEveryMinutes }: TrialChoice): ServerSettings => ({
  ...expectNoFailure(
    readServerSettings(
      {
        GOOGLE_CLIENT_ID: INVENTED_CLIENT.clientId,
        GOOGLE_CLIENT_SECRET: INVENTED_CLIENT.clientSecret,
        TOKEN_KEY: randomBytes(KEY_LENGTH_IN_BYTES).toString('base64'),
        SIGN_IN_ADDRESSES: PEOPLE_OF_THE_TRIAL.join(','),
        GMAIL_LABEL: 'Clients',
        FIRM_DOMAIN: INVENTED_FIRM_DOMAIN,
      },
      port,
    ),
  ).settings,
  checkEveryMinutes,
})

const openPeopleIn = async (folder: string) =>
  expectNoFailure(await openPeople({ DATABASE_URL: pathToFileURL(folder).href }))

export const openTrial = async (
  pageDirectory: string,
  log: FastifyBaseLogger,
  choice: Partial<TrialChoice> = {},
): Promise<Trial> => {
  const { port, checkEveryMinutes } = { ...DEFAULT_CHOICE, ...choice }
  const settings = readInventedSettings({ port, checkEveryMinutes })
  const google = await startTrialGoogle(INVENTED_CLIENT)
  const folder = await mkdtemp(join(tmpdir(), 'open-requests-sign-in-trial-'))
  const databaseFolder = join(folder, 'database')
  const { server, startChecks, stop } = openPageWithChecks({
    pageDirectory,
    settings,
    google: createGoogleSignIn(settings, google.addresses),
    createReader: (refreshToken) => createGmailReader(settings.client, refreshToken, google.addresses),
    opened: await openPeopleIn(databaseFolder),
    longestPause: LONGEST_PAUSE_OF_CHECKS_IN_MILLISECONDS,
    log,
  })
  startChecks()
  return {
    server,
    address: `http://${LOCAL_ADDRESS}:${port}`,
    newEmailsAddress: google.arrivalsAddress,
    databaseFolder,
    close: async () => {
      await stop()
      await google.close()
      await rm(folder, { recursive: true, force: true })
    },
  }
}
