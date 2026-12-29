import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  ACCOUNT_PATH,
  LIST_PATH,
  MARKS_PATH,
  MOST_REQUESTS_PER_MINUTE,
  SIGN_OUT_PATH,
} from '@open-requests/core/localServer'
import { HEALTH_PATH, READY_PATH } from '@open-requests/core/health'
import { writeMarkWish } from '@open-requests/core/markMessages'
import { readPageList, type PageList } from '@open-requests/core/pageList'
import { findLeakedTexts, PORT_OF_INVENTED_GOOGLE } from '@open-requests/core/trial'
import { askDocker, waitUntil } from './docker.ts'
import { runCommand } from './runCommand.ts'
import { createTrialBrowser, type TrialBrowser } from './trialBrowser.ts'
import { composeTrial, FOLDER_OF_SECRETS, isTrialReady } from './trialParts.ts'
import { visitFromTwoAddresses } from './trialVisitors.ts'

const ROOT_CERTIFICATE = '/data/caddy/pki/authorities/local/root.crt'
const NEW_EMAILS = `http://127.0.0.1:${PORT_OF_INVENTED_GOOGLE}/arrivals?arrival=0`
const START_OF_NEW_THREADS = 'new-email-'
const LONGEST_FIRST_CHECK_IN_MILLISECONDS = 30_000
const LONGEST_WAIT_FOR_WORKER_IN_MILLISECONDS = 420_000
const PATIENCE_OF_DOCKER_IN_MILLISECONDS = 10_000
const PROGRAMS = ['server', 'worker']

const failedChecks: string[] = []

const tell = (check: string, isFine: boolean, seen: unknown = ''): void => {
  console.log(`${isFine ? 'ok    ' : 'FAILED'} ${check}${isFine ? '' : `, but it was ${JSON.stringify(seen)}`}`)
  if (!isFine) failedChecks.push(check)
}

const askCompose = async (options: string[]): Promise<string> => {
  const { exitCode, output, complaints } = await composeTrial(options)
  if (exitCode !== 0) throw new Error(`docker compose ${options[0]} ended with ${exitCode}\n${complaints}`)
  return output
}

const readList = async (browser: TrialBrowser): Promise<PageList | null> =>
  readPageList((await browser.ask(LIST_PATH)).body)

const countNewThreads = (list: PageList | null): number =>
  list?.items.filter(({ threadId }) => threadId.startsWith(START_OF_NEW_THREADS)).length ?? 0

const checkOpenRoutes = async (browser: TrialBrowser): Promise<void> => {
  const health = await browser.ask(HEALTH_PATH)
  tell(`${HEALTH_PATH} answers 200`, health.status === 200, health)
  const ready = await browser.ask(READY_PATH)
  tell(`${READY_PATH} answers 200`, ready.status === 200, ready)
  const page = await browser.ask('/')
  tell('the page is there', page.status === 200 && page.body.includes('<title>'), page.status)
  tell('the security headers pass the proxy', page.headers['x-frame-options'] === 'DENY', page.headers)
  const kept = page.headers['strict-transport-security']
  tell('localhost is not bound to https for a year', kept === undefined, kept)
  const otherHost = await browser.ask('/', { headers: { host: 'localhost:1234' } })
  tell('the page is not shown under another name', !otherHost.body.includes('<title>'), otherHost.status)
  const list = await browser.ask(LIST_PATH)
  tell('the list needs a sign-in', list.status === 401, list.status)
}

const checkSignIn = async (browser: TrialBrowser, signal: AbortSignal): Promise<void> => {
  const answer = await browser.signInAs('Mia Berg, who is on the list')
  const session = answer.cookies.find((cookie) => cookie.startsWith('__Host-session=')) ?? ''
  tell('the sign-in leads back to the page', answer.headers.location === '/', answer.headers.location)
  tell('the session cookie is only for https and not for scripts', /; HttpOnly; Secure;/.test(session))
  await waitUntil(async () => ((await readList(browser))?.items.length ?? 0) > 0, {
    longestWait: LONGEST_FIRST_CHECK_IN_MILLISECONDS,
    problem: 'The worker did not read the emails after the sign-in',
    signal,
  })
  tell('the worker read the emails, and the page lists the questions', true)
}

const checkMark = async (browser: TrialBrowser): Promise<string> => {
  const [question] = (await readList(browser))?.items ?? []
  const { body } = writeMarkWish({ questionId: question?.id ?? '', mark: { kind: 'answered' }, seenVersion: 0 })
  const answer = await browser.change(MARKS_PATH, 'PUT', body)
  const marks = await browser.ask(MARKS_PATH)
  tell('a mark is saved', answer.status === 200 && marks.body.includes('answered'), answer)
  return question?.quote ?? ''
}

const checkNewEmail = async (browser: TrialBrowser, signal: AbortSignal): Promise<void> => {
  const before = countNewThreads(await readList(browser))
  await fetch(NEW_EMAILS, { method: 'POST', redirect: 'manual' })
  console.log('A new email arrived. The next check of the worker finds it, which takes up to 6 minutes')
  const arrivedAt = performance.now()
  await waitUntil(async () => countNewThreads(await readList(browser)) > before, {
    longestWait: LONGEST_WAIT_FOR_WORKER_IN_MILLISECONDS,
    problem: 'The worker did not find the new email',
    signal,
  })
  tell(`the worker found the new email after ${Math.round((performance.now() - arrivedAt) / 1000)} seconds`, true)
}

const checkLimits = async (): Promise<void> => {
  const allowed = MOST_REQUESTS_PER_MINUTE['sign-in']
  const { first, second } = await visitFromTwoAddresses()
  tell(`one address gets ${allowed} sign-ins in a minute, also with invented headers`, first[302] === allowed, first)
  tell('another address behind the same proxy is not limited by that', second[302] === 1, second)
}

const checkLogs = async (privateTexts: Record<string, string>): Promise<void> => {
  const leaked = findLeakedTexts(await askCompose(['logs', '--no-color']), privateTexts)
  tell(
    'no log of any container holds a secret, a cookie, a code, an address or a question',
    leaked.length === 0,
    leaked,
  )
}

const checkStop = async (): Promise<void> => {
  const askedAt = performance.now()
  await askCompose(['stop', ...PROGRAMS])
  const duration = performance.now() - askedAt
  tell('page and worker end before Docker loses patience', duration < PATIENCE_OF_DOCKER_IN_MILLISECONDS, duration)
  for (const program of PROGRAMS) {
    const container = await askCompose(['ps', '--all', '--quiet', program])
    const exitCode = await askDocker(['inspect', '--format', '{{.State.ExitCode}}', container])
    tell(`${program} ends with 0`, exitCode === '0', exitCode)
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
    if (!(await isTrialReady())) throw new Error('The trial does not run. Start it first with: vp run trial-up')
    const certificate = await askCompose(['exec', '--no-TTY', 'proxy', 'cat', ROOT_CERTIFICATE])
    const browser = createTrialBrowser(certificate)
    await checkOpenRoutes(browser)
    await checkSignIn(browser, signal)
    const session = browser.cookies.get('__Host-session') ?? ''
    const question = await checkMark(browser)
    await checkLimits()
    await checkNewEmail(browser, signal)
    const signedOut = await browser.change(SIGN_OUT_PATH, 'POST')
    tell('the sign-out ends the session', signedOut.status < 300 && !browser.cookies.has('__Host-session'), signedOut)
    await browser.signInAs('Mia Berg, who is on the list')
    const deleted = await browser.change(ACCOUNT_PATH, 'DELETE')
    tell('everything of a person can be deleted', deleted.status === 200, deleted)
    const after = await browser.ask(LIST_PATH)
    tell('after that the list needs a sign-in again', after.status === 401, after.status)
    await checkStop()
    await checkLogs({
      ...(await readSecrets()),
      ...readPrivatePartsOf(browser.visited),
      session,
      question,
      'the address of a person': 'mia@firm.example',
    })
    tell(`${READY_PATH} answers 200 after the start`, await isTrialReady())
    console.log(failedChecks.length === 0 ? 'The trial works' : `${failedChecks.length} checks failed`)
    return failedChecks.length === 0 ? 0 : 1
  },
})
