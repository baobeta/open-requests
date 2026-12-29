import { access, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test, vi } from 'vite-plus/test'
import { SIGN_IN_PATH } from '@open-requests/core/localServer'
import { collectLog } from '@open-requests/sync/testLog'
import { openTrial, TRIAL_PORT, type Trial } from './signInTrial.ts'
import { createTestBrowser } from './testBrowser.ts'
import { readAccount, readList, waitForFetch } from './testWorld.ts'

const pageDirectory = await mkdtemp(join(tmpdir(), 'open-requests-trial-page-'))
await writeFile(join(pageDirectory, 'index.html'), '<h1>Page</h1>')

const LONGEST_TRIAL_IN_MILLISECONDS = 30_000
const LONGEST_WAIT_IN_MILLISECONDS = 20_000

let trial: Trial

beforeAll(async () => {
  trial = await openTrial(pageDirectory, collectLog().log, { checkEveryMinutes: 0.02 })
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
    expect((await waitForFetch(browser, LONGEST_WAIT_IN_MILLISECONDS)).mailbox).toMatchObject({
      problem: null,
      needsSignIn: false,
    })
    expect((await readList(browser)).items.length).toBeGreaterThan(0)
    expect((await chooseAtGoogle('Tom Falk')).location).toBe('/')
    expect((await chooseAtGoogle('not on the list')).location).toBe('/?sign-in=not-on-the-list')
    const withoutGmail = await chooseAtGoogle('does not allow Gmail')
    expect(withoutGmail.location).toBe('/?sign-in=no-gmail-permission&permission=ended')
    expect((await chooseAtGoogle('Refuse')).location).toBe('/?sign-in=refused-by-person')
  },
  LONGEST_TRIAL_IN_MILLISECONDS,
)

test(
  'shows a new email that arrives at the invented Google without a click in the page',
  async () => {
    const { browser } = await chooseAtGoogle('Mia Berg')
    const { mailbox } = await waitForFetch(browser, LONGEST_WAIT_IN_MILLISECONDS)
    const before = await readList(browser)
    await fetch(new URL('?arrival=0', trial.newEmailsAddress), { method: 'POST' })
    await vi.waitFor(async () => expect((await readAccount(browser)).mailbox.fetchedAt).not.toBe(mailbox.fetchedAt), {
      timeout: LONGEST_WAIT_IN_MILLISECONDS,
      interval: 200,
    })
    const after = await readList(browser)
    const newItems = after.items.filter(({ id }) => !before.items.some((known) => known.id === id))
    expect(after.items).toHaveLength(before.items.length + 1)
    expect(newItems).toMatchObject([{ quote: 'When does the crane arrive?', daysWaiting: 0 }])
  },
  LONGEST_TRIAL_IN_MILLISECONDS,
)

test('leaves nothing behind', async () => {
  const other = await openTrial(pageDirectory, collectLog().log)
  await other.close()
  await expect(access(other.databaseFolder)).rejects.toThrow()
})
