import { access, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vite-plus/test'
import { SIGN_IN_PATH } from '@open-requests/core/localServer'
import { openTrial, TRIAL_PORT, type Trial } from './signInTrial.ts'
import { createTestBrowser } from './testBrowser.ts'
import { readList, waitForFetch } from './testWorld.ts'

const pageDirectory = await mkdtemp(join(tmpdir(), 'open-requests-trial-page-'))
await writeFile(join(pageDirectory, 'index.html'), '<h1>Page</h1>')

const LONGEST_TRIAL_IN_MILLISECONDS = 30_000

let trial: Trial

beforeAll(async () => {
  trial = await openTrial(pageDirectory, () => {})
})

afterAll(async () => {
  await trial.close()
  await rm(pageDirectory, { recursive: true })
}, LONGEST_TRIAL_IN_MILLISECONDS)

const chooseAtGoogle = async (label: string) => {
  const browser = createTestBrowser(trial.server, trial.address)
  const started = await browser.open(SIGN_IN_PATH)
  const addressAtGoogle = started.headers.location ?? ''
  const page = await (await fetch(addressAtGoogle)).text()
  const link = [...page.matchAll(/href="([^"]+)">([^<]+)</g)].find(([, , text]) => text?.includes(label))
  const chosen = new URL((link?.[1] ?? '').replaceAll('&amp;', '&'), addressAtGoogle).href
  const answer = await browser.open(await browser.allowAtGoogle(chosen))
  return { browser, location: answer.headers.location }
}

test('has its own address, and its own database in the folder for temporary files', () => {
  expect(TRIAL_PORT).toBe(4312)
  expect(trial.address).toBe('http://127.0.0.1:4312')
  expect(trial.databaseFolder.startsWith(tmpdir())).toBe(true)
})

test(
  'lets everybody who is on the list in, and nobody else',
  async () => {
    const { browser, location } = await chooseAtGoogle('Mia Berg')
    expect(location).toBe('/')
    expect((await waitForFetch(browser)).mailbox).toMatchObject({ problem: null, needsSignIn: false })
    expect((await readList(browser)).items.length).toBeGreaterThan(0)
    expect((await chooseAtGoogle('Tom Falk')).location).toBe('/')
    expect((await chooseAtGoogle('not on the list')).location).toBe('/?sign-in=not-on-the-list')
    const withoutGmail = await chooseAtGoogle('does not allow Gmail')
    expect(withoutGmail.location).toBe('/?sign-in=no-gmail-permission&permission=ended')
    expect((await chooseAtGoogle('Refuse')).location).toBe('/?sign-in=refused-by-person')
  },
  LONGEST_TRIAL_IN_MILLISECONDS,
)

test('leaves nothing behind', async () => {
  const other = await openTrial(pageDirectory, () => {})
  await other.close()
  await expect(access(other.databaseFolder)).rejects.toThrow()
})
