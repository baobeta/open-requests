import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { FastifyInstance } from 'fastify'
import { INVENTED_FIRM_DOMAIN, inventedPeople } from '@open-requests/core/case'
import type { Failure } from '@open-requests/core/commandResult'
import { LOCAL_ADDRESS } from '@open-requests/core/localServer'
import type { Person, Thread } from '@open-requests/core/mail'
import { readServerSettings, type ServerSettings } from '@open-requests/core/serverSettings'
import { startFakeGoogle, type FakeAccount, type FakeBehavior } from '@open-requests/gmail/fakeGoogle'
import type { FakeMailbox } from '@open-requests/gmail/fakeMailbox'
import { createGmailReader, createGoogleSignIn } from '@open-requests/gmail/googleClient'
import { inventedMailbox } from '@open-requests/mailbox/mailbox'
import { openPeople } from '@open-requests/store/openStore'
import { startMailboxChecks } from '@open-requests/sync/startMailboxChecks'
import { createPageServerWithSignIn } from './pageServer.ts'

export type Trial = {
  server: FastifyInstance
  address: string
  newEmailsAddress: string
  databaseFolder: string
  close: () => Promise<void>
}

type TrialChoice = { port: number; checkEveryMinutes: number }

export const TRIAL_PORT = 4312

const DELAY_OF_INVENTED_GOOGLE_IN_MILLISECONDS = 50
const LONGEST_PAUSE_OF_CHECKS_IN_MILLISECONDS = 5_000
const DEFAULT_CHOICE: TrialChoice = { port: TRIAL_PORT, checkEveryMinutes: 1 }
const KEY_LENGTH_IN_BYTES = 32
const INVENTED_CLIENT = { clientId: 'invented-client', clientSecret: 'invented-secret' }
const NEW_QUESTIONS = ['When does the crane arrive?', 'Who signs the grid contract?', 'Can we meet on Friday?']
const { mia, tom, anna } = inventedPeople

const makeAccount = ({ name, address }: Person, threads: Thread[]): FakeAccount => ({
  subject: `invented-${name}`,
  address,
  threads,
})

const isAbout = ({ emails }: Thread, { address }: Person): boolean =>
  emails.some(({ from, to, cc }) => [from, ...to, ...cc].some((person) => person.address === address))

const listChoices = (threads: Thread[]): FakeBehavior['choices'] => {
  const accountOfMia = makeAccount(mia, threads)
  const threadsOfTom = threads.filter((thread) => isAbout(thread, tom))
  return [
    { label: 'Mia Berg, who is on the list', change: { account: accountOfMia } },
    { label: 'Tom Falk, who is on the list', change: { account: makeAccount(tom, threadsOfTom) } },
    { label: 'Anna Roth, who is not on the list', change: { account: makeAccount(anna, []) } },
    {
      label: 'Mia Berg, who does not allow Gmail',
      change: { account: accountOfMia, givenScopes: ['openid', 'email'] },
    },
    { label: 'Refuse everything', change: { errorAtPermission: 'access_denied' } },
  ]
}

const makeNewThread = (number: number): Thread => {
  const id = `new-email-${number}`
  const body = NEW_QUESTIONS[number % NEW_QUESTIONS.length] ?? ''
  const sentAt = new Date().toISOString()
  return {
    id,
    emails: [{ id: `${id}-1`, sentAt, from: anna, to: [mia], cc: [], subject: 'Solar park Eastfield', body }],
  }
}

const listArrivalOf = ({ addThread }: FakeMailbox): FakeBehavior['arrivals'][number] => {
  let arrivedCount = 0
  return {
    label: 'A new email for Mia Berg arrives',
    arrive: () => {
      addThread(makeNewThread(arrivedCount))
      arrivedCount += 1
    },
  }
}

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
        SIGN_IN_ADDRESSES: [mia.address, tom.address].join(','),
        GMAIL_LABEL: 'Clients',
        FIRM_DOMAIN: INVENTED_FIRM_DOMAIN,
      },
      port,
    ),
  ).settings,
  checkEveryMinutes,
})

const openPeopleIn = (folder: string) => expectNoFailure(openPeople({ DATABASE_URL: pathToFileURL(folder).href }))

export const openTrial = async (
  pageDirectory: string,
  reportFailure: (description: string) => void,
  choice: Partial<TrialChoice> = {},
): Promise<Trial> => {
  const { port, checkEveryMinutes } = { ...DEFAULT_CHOICE, ...choice }
  const threads = await inventedMailbox.readThreads()
  const settings = readInventedSettings({ port, checkEveryMinutes })
  const accountOfMia = makeAccount(mia, threads)
  const google = await startFakeGoogle(INVENTED_CLIENT, accountOfMia)
  google.behavior.choices = listChoices(threads)
  google.behavior.arrivals = [listArrivalOf(google.openMailbox(accountOfMia))]
  google.behavior.delayInMilliseconds = DELAY_OF_INVENTED_GOOGLE_IN_MILLISECONDS
  const folder = await mkdtemp(join(tmpdir(), 'open-requests-sign-in-trial-'))
  const databaseFolder = join(folder, 'database')
  const { people, jobs } = openPeopleIn(databaseFolder)
  const checks = startMailboxChecks({
    people,
    jobs,
    settings,
    createReader: (refreshToken) => createGmailReader(settings.client, refreshToken, google.addresses),
    longestPause: LONGEST_PAUSE_OF_CHECKS_IN_MILLISECONDS,
    report: reportFailure,
  })
  const server = createPageServerWithSignIn({
    pageDirectory,
    readCurrentTime: () => new Date(),
    reportFailure,
    settings,
    google: createGoogleSignIn(settings, google.addresses),
    people,
    jobs,
    checks,
  })
  return {
    server,
    address: `http://${LOCAL_ADDRESS}:${port}`,
    newEmailsAddress: google.arrivalsAddress,
    databaseFolder,
    close: async () => {
      await Promise.all([server.close(), checks.stop()])
      await people.close()
      await google.close()
      await rm(folder, { recursive: true, force: true })
    },
  }
}
