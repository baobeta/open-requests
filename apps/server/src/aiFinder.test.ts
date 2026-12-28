import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { AI_LIMIT_REACHED, nameDayOfSpending, type AiFinder } from '@open-requests/core/aiSpending'
import { DRAFTS_PATH, LIST_PATH } from '@open-requests/core/localServer'
import { THREAD_NOT_CHECKED } from '@open-requests/core/threadChecks'
import type { FinderAnswer } from '@open-requests/core/questions'
import type { createFinder } from '@open-requests/mailbox/finders'
import type { People } from '@open-requests/store/people'
import type { Store } from '@open-requests/store/store'
import { createTestBrowser } from './testBrowser.ts'
import { mia, openTestWorld, readList, STARTED_AT, waitForFetch, type TestWorld } from './testWorld.ts'

const aiFinder: AiFinder = {
  finder: 'claude-haiku-5-5',
  price: { inputCentsPerMillion: 1_000_000, outputCentsPerMillion: 0, largeRequest: null },
  centsPerPersonAndDay: 10,
  centsPerDay: 25,
}
const TODAY = nameDayOfSpending(new Date(STARTED_AT))

let world: TestWorld
beforeEach(async () => {
  world = await openTestWorld()
})
afterEach(() => world.close())

const signInWith = async (people: People, change: { aiFinder: AiFinder | null }) => {
  const askClaude = vi.fn(async (): Promise<FinderAnswer> => ({ outcome: 'checked', found: [] }))
  const makeFinder: typeof createFinder = (_name, reportTokens) => async () => {
    reportTokens({ input: 4, output: 0 })
    return askClaude()
  }
  const server = world.createServer(change, people, makeFinder)
  world.google.behavior.account = mia
  const browser = createTestBrowser(server)
  await browser.signIn()
  await waitForFetch(browser)
  return { browser, askClaude, server, personId: await world.personIdOf(browser) }
}

test('Claude checks each conversation once, also when the page asks for everything at the same time', async () => {
  const { browser, askClaude, server, personId } = await signInWith(world.people, { aiFinder })
  const [list] = await Promise.all([readList(browser), readList(browser), browser.open(DRAFTS_PATH)])
  expect(list.finder.name).toBe('Claude (claude-haiku-5-5)')
  expect(list.notChecked).toEqual([])
  expect(askClaude).toHaveBeenCalledTimes(1)
  expect(await world.people.spendingOf(personId).readCents(TODAY)).toMatchObject({ outcome: 'read', cents: 4 })
  await server.close()
})

test('when the limit of the day is reached the page names the conversation that was not checked', async () => {
  const { browser, askClaude, server, personId } = await signInWith(world.people, { aiFinder })
  const cost = { day: TODAY, finder: aiFinder.finder, tokens: { input: 10, output: 0 }, cents: 10 }
  await world.people.spendingOf(personId).add(cost)
  const list = await readList(browser)
  expect(list.notChecked).toMatchObject([{ reason: AI_LIMIT_REACHED.reason }])
  expect(askClaude).not.toHaveBeenCalled()
  await server.close()
})

test('who deletes everything and signs in again cannot spend more than the limit for everybody together', async () => {
  const paid = await signInWith(world.people, { aiFinder })
  const cost = { day: TODAY, finder: aiFinder.finder, tokens: { input: 10, output: 0 }, cents: 10 }
  await world.people.spendingOf(paid.personId).add(cost)
  await world.people.spendingOf(paid.personId).add({ ...cost, cents: 15 })
  await world.people.deletePerson(paid.personId)
  await paid.server.close()
  const { browser, askClaude, server, personId } = await signInWith(world.people, { aiFinder })
  expect(personId).not.toBe(paid.personId)
  expect((await readList(browser)).notChecked).toMatchObject([{ reason: AI_LIMIT_REACHED.reason }])
  expect(askClaude).not.toHaveBeenCalled()
  await server.close()
})

test('when Claude cannot be asked, neither the page nor the log repeats what the library says', async () => {
  const { browser, askClaude, server } = await signInWith(world.people, { aiFinder })
  askClaude.mockRejectedValue(Object.assign(new Error('Secret words of the library'), { status: 500 }))
  const list = await readList(browser)
  expect(list.notChecked).toMatchObject([{ reason: THREAD_NOT_CHECKED.reason }])
  expect(JSON.stringify([list, world.reported])).not.toContain('Secret words')
  expect(world.reported).toContain('A conversation could not be checked (500)')
  await server.close()
})

test('a check with Claude never writes emails that it read from the database', async () => {
  const saveThreads = vi.fn<Store['saveThreads']>()
  const people: People = { ...world.people, storeOf: (id) => ({ ...world.people.storeOf(id), saveThreads }) }
  const { browser, askClaude, server } = await signInWith(people, { aiFinder })
  expect((await browser.open(LIST_PATH)).statusCode).toBe(200)
  expect(askClaude).toHaveBeenCalledTimes(1)
  expect(saveThreads).not.toHaveBeenCalled()
  await server.close()
})

test('without the settings for Claude the emails are checked with the free word rules', async () => {
  const { browser, server, personId } = await signInWith(world.people, { aiFinder: null })
  expect((await readList(browser)).finder.name).toBe('Word rules')
  expect(await world.people.spendingOf(personId).readCents(TODAY)).toMatchObject({ outcome: 'read', cents: 0 })
  await server.close()
})
