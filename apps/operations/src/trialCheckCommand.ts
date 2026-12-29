import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  ACCOUNT_PATH,
  LIST_PATH,
  MARKS_PATH,
  MOST_REQUESTS_PER_MINUTE,
  SIGN_OUT_PATH,
} from '@open-requests/core/localServer'
import { describeFailedDocker } from '@open-requests/core/dockerMessages'
import { HEALTH_PATH, READY_PATH } from '@open-requests/core/health'
import { writeMarkWish } from '@open-requests/core/markMessages'
import { readPageList, type PageList } from '@open-requests/core/pageList'
import {
  A_NEW_EMAIL_ARRIVED,
  CHECKS_OF_THE_TRIAL,
  describeCheckOfTrial,
  describeEndOfTrial,
  findLeakedTexts,
  NEW_EMAIL_NOT_FOUND,
  NO_EMAILS_AFTER_SIGN_IN,
  PORT_OF_INVENTED_GOOGLE,
  TRIAL_DOES_NOT_RUN,
  USER_OF_THE_PROGRAMS,
} from '@open-requests/core/trial'
import { askDocker, waitUntil } from './docker.ts'
import { runCommand } from './runCommand.ts'
import { createTrialBrowser, type TrialBrowser } from './trialBrowser.ts'
import { composeTrial, FOLDER_OF_SECRETS, isTrialReady } from './trialParts.ts'
import { askAsProgram, readUsersOfDatabase } from './trialDatabase.ts'
import { visitFromThreeAddresses } from './trialVisitors.ts'

const ROOT_CERTIFICATE = '/data/caddy/pki/authorities/local/root.crt'
const NEW_EMAILS = `http://127.0.0.1:${PORT_OF_INVENTED_GOOGLE}/arrivals?arrival=0`
const START_OF_NEW_THREADS = 'new-email-'
const LONGEST_FIRST_CHECK_IN_MILLISECONDS = 30_000
const LONGEST_WAIT_FOR_WORKER_IN_MILLISECONDS = 420_000
const PATIENCE_OF_DOCKER_IN_MILLISECONDS = 10_000
const PROGRAMS = ['server', 'worker']

const failedChecks: string[] = []

const tell = (check: keyof typeof CHECKS_OF_THE_TRIAL, isFine: boolean, seen: unknown = ''): void => {
  console.log(describeCheckOfTrial(CHECKS_OF_THE_TRIAL[check], { isFine, seen }))
  if (!isFine) failedChecks.push(check)
}

const askCompose = async (options: string[]): Promise<string> => {
  const { exitCode, output, complaints } = await composeTrial(options)
  if (exitCode !== 0)
    throw new Error(describeFailedDocker({ options: [`compose ${options[0]}`], exitCode, complaints }))
  return output
}

const readList = async (browser: TrialBrowser): Promise<PageList | null> =>
  readPageList((await browser.ask(LIST_PATH)).body)

const countNewThreads = (list: PageList | null): number =>
  list?.items.filter(({ threadId }) => threadId.startsWith(START_OF_NEW_THREADS)).length ?? 0

const checkOpenRoutes = async (browser: TrialBrowser): Promise<void> => {
  const health = await browser.ask(HEALTH_PATH)
  tell('health', health.status === 200, health)
  const ready = await browser.ask(READY_PATH)
  tell('ready', ready.status === 200, ready)
  const page = await browser.ask('/')
  tell('page', page.status === 200 && page.body.includes('<title>'), page.status)
  tell('securityHeaders', page.headers['x-frame-options'] === 'DENY', page.headers)
  const kept = page.headers['strict-transport-security']
  tell('transportSecurity', kept === undefined, kept)
  const otherHost = await browser.ask('/', { headers: { host: 'localhost:1234' } })
  tell('otherName', !otherHost.body.includes('<title>'), otherHost.status)
  const list = await browser.ask(LIST_PATH)
  tell('listNeedsSignIn', list.status === 401, list.status)
}

const checkSignIn = async (browser: TrialBrowser, signal: AbortSignal): Promise<void> => {
  const answer = await browser.signInAs('Mia Berg, who is on the list')
  const session = answer.cookies.find((cookie) => cookie.startsWith('__Host-session=')) ?? ''
  tell('signInLeadsBack', answer.headers.location === '/', answer.headers.location)
  tell('sessionCookie', /; HttpOnly; Secure;/.test(session))
  await waitUntil(async () => ((await readList(browser))?.items.length ?? 0) > 0, {
    longestWait: LONGEST_FIRST_CHECK_IN_MILLISECONDS,
    problem: NO_EMAILS_AFTER_SIGN_IN,
    signal,
  })
  tell('emailsRead', true)
}

const checkMark = async (browser: TrialBrowser): Promise<string> => {
  const [question] = (await readList(browser))?.items ?? []
  const { body } = writeMarkWish({ questionId: question?.id ?? '', mark: { kind: 'answered' }, seenVersion: 0 })
  const answer = await browser.change(MARKS_PATH, 'PUT', body)
  const marks = await browser.ask(MARKS_PATH)
  tell('mark', answer.status === 200 && marks.body.includes('answered'), answer)
  return question?.quote ?? ''
}

const checkNewEmail = async (browser: TrialBrowser, signal: AbortSignal): Promise<void> => {
  const before = countNewThreads(await readList(browser))
  await fetch(NEW_EMAILS, { method: 'POST', redirect: 'manual' })
  console.log(A_NEW_EMAIL_ARRIVED)
  await waitUntil(async () => countNewThreads(await readList(browser)) > before, {
    longestWait: LONGEST_WAIT_FOR_WORKER_IN_MILLISECONDS,
    problem: NEW_EMAIL_NOT_FOUND,
    signal,
  })
  tell('newEmail', true)
}

const checkLimits = async (): Promise<void> => {
  const allowed = MOST_REQUESTS_PER_MINUTE['sign-in']
  const { neighbour, first, second } = await visitFromThreeAddresses()
  tell('limitOfOneAddress', first[302] === allowed, first)
  tell('limitOfAnotherAddress', second[302] === 1, second)
  tell('neighbourOfProxy', neighbour[302] === allowed, neighbour)
}

const checkDatabase = async (browser: TrialBrowser): Promise<void> => {
  const encrypted = await askAsProgram('SELECT count(*) FROM person', 'require')
  tell('encryptedConnection', encrypted.exitCode === 0 && encrypted.output === '1', encrypted)
  const plain = await askAsProgram('SELECT 1', 'disable')
  tell('plainConnection', plain.exitCode !== 0 && plain.complaints.includes('no encryption'), plain)
  const user = await askAsProgram('CREATE ROLE intruder', 'require')
  tell('newUser', user.complaints.includes('permission denied to create role'), user)
  const table = await askAsProgram('CREATE TABLE intruder (id integer)', 'require')
  tell('newTable', table.complaints.includes('permission denied for schema public'), table)
  await browser.ask(READY_PATH)
  const users = await readUsersOfDatabase()
  tell('usersOfDatabase', users === USER_OF_THE_PROGRAMS, users)
}

const checkLogs = async (privateTexts: Record<string, string>): Promise<void> => {
  const leaked = findLeakedTexts(await askCompose(['logs', '--no-color']), privateTexts)
  tell('logs', leaked.length === 0, leaked)
}

const checkStop = async (): Promise<void> => {
  const askedAt = performance.now()
  await askCompose(['stop', ...PROGRAMS])
  const duration = performance.now() - askedAt
  tell('stopInTime', duration < PATIENCE_OF_DOCKER_IN_MILLISECONDS, duration)
  for (const program of PROGRAMS) {
    const container = await askCompose(['ps', '--all', '--quiet', program])
    const exitCode = await askDocker(['inspect', '--format', '{{.State.ExitCode}}', container])
    tell('goodEnd', exitCode === '0', { program, exitCode })
  }
  await askCompose(['up', '--detach', '--wait'])
}

const readSecrets = async (): Promise<Record<string, string>> => {
  const names = await readdir(FOLDER_OF_SECRETS)
  return Object.fromEntries(
    await Promise.all(names.map(async (name) => [name, await readFile(join(FOLDER_OF_SECRETS, name), 'utf8')])),
  )
}

const readPrivatePartsOf = (addresses: string[]): Record<string, string> =>
  Object.fromEntries(
    addresses.flatMap((address, index) =>
      ['code', 'state'].map((name) => [
        `${name} ${index}`,
        new URL(address, 'https://localhost').searchParams.get(name) ?? '',
      ]),
    ),
  )

await runCommand({
  run: async (signal) => {
    if (!(await isTrialReady())) throw new Error(TRIAL_DOES_NOT_RUN)
    const certificate = await askCompose(['exec', '--no-TTY', 'proxy', 'cat', ROOT_CERTIFICATE])
    const browser = createTrialBrowser(certificate)
    await checkOpenRoutes(browser)
    await checkSignIn(browser, signal)
    const session = browser.cookies.get('__Host-session') ?? ''
    const question = await checkMark(browser)
    await checkLimits()
    await checkDatabase(browser)
    await checkNewEmail(browser, signal)
    const signedOut = await browser.change(SIGN_OUT_PATH, 'POST')
    tell('signOut', signedOut.status < 300 && !browser.cookies.has('__Host-session'), signedOut)
    await browser.signInAs('Mia Berg, who is on the list')
    const deleted = await browser.change(ACCOUNT_PATH, 'DELETE')
    tell('deletion', deleted.status === 200, deleted)
    const after = await browser.ask(LIST_PATH)
    tell('listAfterDeletion', after.status === 401, after.status)
    await checkStop()
    await checkLogs({
      ...(await readSecrets()),
      ...readPrivatePartsOf(browser.visited),
      session,
      question,
      'the address of a person': 'mia@firm.example',
    })
    tell('readyAfterStart', await isTrialReady())
    console.log(describeEndOfTrial(failedChecks.length))
    return failedChecks.length === 0 ? 0 : 1
  },
})
