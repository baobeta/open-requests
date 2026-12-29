import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import {
  AI_LIMIT_REACHED,
  OTHERS_ARE_CHECKED_NOW,
  nameDayOfSpending,
  type AiFinder,
} from '@open-requests/core/aiSpending'
import { CLAUDE_DID_NOT_ANSWER, CLAUDE_NOT_REACHED } from '@open-requests/core/claudeCall'
import { DRAFTS_PATH, LIST_PATH } from '@open-requests/core/localServer'
import type { FinderAnswer } from '@open-requests/core/questions'
import { refuseWith, startFakeClaude, type FakeClaude } from '@open-requests/mailbox/fakeClaude'
import type { createFinder } from '@open-requests/mailbox/finders'
import type { People } from '@open-requests/store/people'
import type { Store } from '@open-requests/store/store'
import { createTestBrowser } from './testBrowser.ts'
import { mia, openTestWorld, readList, STARTED_AT, tom, waitForFetch, type TestWorld } from './testWorld.ts'

const aiFinder: AiFinder = {
  finder: 'claude-haiku-5-5',
  price: { inputCentsPerMillion: 0, outputCentsPerMillion: 250, largeRequest: null },
  centsPerPersonAndDay: 10,
  centsPerDay: 25,
}
const HIGHEST_CENTS = 4
const TODAY = nameDayOfSpending(new Date(STARTED_AT))

let world: TestWorld
beforeEach(async () => {
  world = await openTestWorld()
})
afterEach(() => world.close())

type Setting = { aiFinder: AiFinder | null }

const signInAtServer = async (server: FastifyInstance) => {
  world.google.behavior.account = mia
  const browser = createTestBrowser(server)
  await browser.signIn()
  await waitForFetch(browser)
  return { browser, server, personId: await world.personIdOf(browser) }
}

const signInWith = async (people: People, change: Setting) => {
  const askClaude = vi.fn(async (): Promise<FinderAnswer> => ({ outcome: 'checked', found: [] }))
  const makeFinder: typeof createFinder = (_name, reportTokens) => async () => {
    const found = await askClaude()
    reportTokens({ input: 900, output: 4_000 })
    return found
  }
  return { ...(await signInAtServer(world.createServer(change, people, makeFinder))), askClaude }
}

test('Claude checks each conversation once, also when the page asks for everything at the same time', async () => {
  const { browser, askClaude, server, personId } = await signInWith(world.people, { aiFinder })
  const [list] = await Promise.all([readList(browser), readList(browser), browser.open(DRAFTS_PATH)])
  expect(list.finder.name).toBe('Claude (claude-haiku-5-5)')
  expect(list.notChecked).toEqual([])
  expect(askClaude).toHaveBeenCalledTimes(1)
  expect(await world.people.spendingOf(personId).readCents(TODAY)).toMatchObject({ outcome: 'read', cents: 1 })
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

test('while another person is checked the page asks for some minutes of patience, and then the list is complete', async () => {
  const answer = Promise.withResolvers<FinderAnswer>()
  const onlyOneAtOnce = { ...aiFinder, centsPerDay: HIGHEST_CENTS + 1 }
  const { browser, askClaude, server } = await signInWith(world.people, { aiFinder: onlyOneAtOnce })
  askClaude.mockReturnValueOnce(answer.promise)
  const listOfFirst = readList(browser)
  await vi.waitFor(() => expect(askClaude).toHaveBeenCalledTimes(1))
  world.google.behavior.account = tom
  const second = createTestBrowser(server)
  await second.signIn()
  await waitForFetch(second)
  expect((await readList(second)).notChecked).toMatchObject([{ reason: OTHERS_ARE_CHECKED_NOW.reason }])
  answer.resolve({ outcome: 'checked', found: [] })
  await listOfFirst
  expect((await readList(second)).notChecked).toEqual([])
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

test('when Claude cannot be asked, the page says so, and neither it nor the log repeats what the library says', async () => {
  const { browser, askClaude, server, personId } = await signInWith(world.people, { aiFinder })
  askClaude.mockRejectedValue(Object.assign(new Error('Secret words of the library'), { status: 500 }))
  const list = await readList(browser)
  expect(list.notChecked).toMatchObject([{ reason: CLAUDE_NOT_REACHED.reason }])
  expect(JSON.stringify([list, world.reported])).not.toContain('Secret words')
  expect(world.reported).toContain('A conversation could not be checked (500)')
  expect(await world.people.spendingOf(personId).readCents(TODAY)).toMatchObject({ cents: 0, centsOfEverybody: 0 })
  await server.close()
})

describe('with the real library and an invented Claude', () => {
  let claude: FakeClaude
  beforeEach(async () => {
    claude = await startFakeClaude()
    for (const [name, value] of Object.entries(claude.environment)) vi.stubEnv(name, value)
  })
  afterEach(async () => {
    vi.unstubAllEnvs()
    await claude.close()
  })

  test('a conversation is checked, and its real price is counted', async () => {
    const { browser, server, personId } = await signInAtServer(world.createServer({ aiFinder }))
    expect((await readList(browser)).notChecked).toEqual([])
    expect(claude.askedCount()).toBe(1)
    expect(await world.people.spendingOf(personId).readCents(TODAY)).toMatchObject({ cents: expect.closeTo(0.02) })
    await server.close()
  })

  test('a conversation that Claude did not answer is counted once, however often the page asks on this day', async () => {
    claude.behavior.answer = 'cut-connection'
    const { browser, server, personId } = await signInAtServer(world.createServer({ aiFinder }))
    const { reason } = CLAUDE_DID_NOT_ANSWER
    expect((await readList(browser)).notChecked).toMatchObject([{ reason }])
    await browser.open(DRAFTS_PATH)
    expect((await readList(browser)).notChecked).toMatchObject([{ reason }])
    expect(claude.askedCount()).toBe(1)
    expect(await world.people.spendingOf(personId).readCents(TODAY)).toMatchObject({ cents: HIGHEST_CENTS })
    await server.close()
  })

  test('a request that failed is not sent again by itself', async () => {
    claude.behavior.answer = refuseWith(529)
    const { browser, server } = await signInAtServer(world.createServer({ aiFinder }))
    expect((await readList(browser)).notChecked).toMatchObject([{ reason: CLAUDE_NOT_REACHED.reason }])
    expect(claude.askedCount()).toBe(1)
    await server.close()
  })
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
