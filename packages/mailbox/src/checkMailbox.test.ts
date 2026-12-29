import { afterAll, expect, test, vi } from 'vite-plus/test'
import {
  CLAUDE_DID_NOT_ANSWER,
  CONVERSATION_REFUSED,
  CONVERSATION_TOO_LONG,
  REFUSED_FOR_UNKNOWN_REASON,
} from '@open-requests/core/claudeCall'
import { CLAUDE_INSTRUCTIONS_VERSION } from '@open-requests/core/claudePrompt'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import type { Thread } from '@open-requests/core/mail'
import type { FailedAnswer, FinderAnswer } from '@open-requests/core/questions'
import { openInMemoryDatabase, type Database } from '@open-requests/store/openDatabase'
import { createStore } from '@open-requests/store/postgresStore'
import type { Store } from '@open-requests/store/store'
import { checkMailbox, type CheckParts } from './checkMailbox.ts'
import type { QuestionFinder } from './checkThreads.ts'
import { inventedMailbox, type Mailbox } from './mailbox.ts'

const LONGEST_TEST_IN_MILLISECONDS = 60_000
const QUOTE = 'When is the visit?'
const { mia, anna } = inventedPeople
const question = { day: '2026-11-02', from: anna, to: [mia], body: QUOTE }
const makeThread = (id: string, ...bodies: string[]) =>
  makeCase(id, 'direct', 'Visit', [question, ...bodies.map((body) => ({ ...question, body }))]).thread
const threads = ['c', 'a', 'b'].map((id) => makeThread(id))

const mailboxWith = (shownThreads: Thread[]): Mailbox => ({ ...inventedMailbox, readThreads: async () => shownThreads })

const database = openInMemoryDatabase()
afterAll(() => database.close())
let mailboxCount = 0
const createNewStore = (): Store => createStore(database, `mailbox-${(mailboxCount += 1)}`)

const findOneQuestion: QuestionFinder = async ({ id }) => ({
  outcome: 'checked',
  found: [{ emailId: `${id}-1`, quote: QUOTE, status: 'open' }],
})

const prepareCheck = (store: Store, answer: QuestionFinder = findOneQuestion, change: Partial<CheckParts> = {}) => {
  const findQuestions = vi.fn(answer)
  const logs: string[] = []
  const parts: CheckParts = {
    store,
    readCurrentTime: () => new Date('2026-12-28T10:00:00Z'),
    log: (message) => logs.push(message),
    reportFailure: (message) => logs.push(message),
    makeFinder: () => findQuestions,
    ...change,
  }
  const check = async (shownThreads = threads, finder = 'claude-invented') => {
    findQuestions.mockClear()
    const checked = await checkMailbox(mailboxWith(shownThreads), finder, parts)
    return { checked, checkedIds: findQuestions.mock.calls.map(([thread]) => thread.id) }
  }
  return { check, logs }
}

const databaseThatMustStayClosed: Database = {
  isFolder: true,
  readState: async () => Promise.reject(new Error('The database was used')),
  exists: async () => Promise.reject(new Error('The database was used')),
  open: async () => Promise.reject(new Error('The database was used')),
  close: async () => {},
}

test('builds the list of a mailbox and logs only counts', async () => {
  const logs: string[] = []
  const checked = await checkMailbox(inventedMailbox, 'prepared', {
    store: createStore(databaseThatMustStayClosed, 'invented'),
    readCurrentTime: () => new Date(),
    log: (message) => logs.push(message),
    reportFailure: (message) => logs.push(message),
  })
  if (checked.outcome === 'failed') throw new Error(checked.reason)
  const { list } = checked
  expect(list.items.length).toBeGreaterThan(0)
  expect(list.finder.name).toBe('Prepared answers')
  expect(logs.join('\n')).toContain(`Open questions: ${list.items.length}`)
  expect(logs.join('\n')).not.toContain(list.items[0]?.quote)
})

test('an unknown finder is a failure', async () => {
  const { check } = prepareCheck(createNewStore())
  expect((await check(threads, 'ruels')).checked).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('Unknown finder: ruels'),
  })
})

test.each(['rules', 'prepared'])(
  'the free finder %s always checks again and never uses the database',
  async (finder) => {
    const { check } = prepareCheck(createStore(databaseThatMustStayClosed, 'invented'))
    expect((await check(threads, finder)).checkedIds).toEqual(['c', 'a', 'b'])
    expect((await check(threads, finder)).checkedIds).toEqual(['c', 'a', 'b'])
  },
)

test(
  'nothing is paid twice: a second check of the same mailbox asks the finder nothing and shows the same list',
  async () => {
    const store = createNewStore()
    const { check, logs } = prepareCheck(store)
    const first = await check()
    expect(first.checkedIds).toEqual(['c', 'a', 'b'])
    const second = await prepareCheck(store).check()
    expect(second.checkedIds).toEqual([])
    expect(second.checked).toEqual(first.checked)
    expect(logs.join('\n')).not.toMatch(/visit|anna/i)
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test('only a thread that changed and a new thread are checked again', async () => {
  const { check } = prepareCheck(createNewStore())
  await check()
  const changed = makeThread('a', 'I am still waiting.')
  const { checked, checkedIds } = await check([
    makeThread('d'),
    ...threads.map((thread) => (thread.id === 'a' ? changed : thread)),
  ])
  expect(checkedIds).toEqual(['d', 'a'])
  if (checked.outcome === 'failed') throw new Error(checked.reason)
  expect(checked.list.threads.map(({ id }) => id)).toEqual(['d', 'c', 'a', 'b'])
})

test('threads that were read from the database are not written back over newer ones', async () => {
  const store = createNewStore()
  const newer = makeThread('a', 'I am still waiting.')
  await store.saveThreads([newer], '2026-12-28T09:59:00.000Z')
  const { checkedIds, checked } = await prepareCheck(store, findOneQuestion, { areThreadsSaved: true }).check([
    makeThread('a'),
  ])
  expect(checked).toMatchObject({ outcome: 'checked', list: { items: [{}] } })
  expect(checkedIds).toEqual(['a'])
  expect(await store.readThreads()).toMatchObject({ threads: [{ thread: newer }] })
  expect((await prepareCheck(store, findOneQuestion, { areThreadsSaved: true }).check([newer])).checkedIds).toEqual([
    'a',
  ])
})

test('another model checks again, and so does another version of the instructions', async () => {
  const store = createNewStore()
  const { check } = prepareCheck(store)
  await check()
  expect((await check(threads, 'claude-other')).checkedIds).toHaveLength(3)
  expect((await check()).checkedIds).toEqual([])
  const saved = await store.readChecks(`claude-invented@${CLAUDE_INSTRUCTIONS_VERSION}`)
  expect(saved).toMatchObject({ outcome: 'read', checks: [{}, {}, {}] })
  expect(await store.readChecks(`claude-invented@${CLAUDE_INSTRUCTIONS_VERSION + 1}`)).toMatchObject({ checks: [] })
})

test('a thread that could not be checked is tried again, and the others are not', async () => {
  let isBroken = true
  const answer: QuestionFinder = async (thread): Promise<FinderAnswer> => {
    if (thread.id === 'a' && isBroken) throw new Error('no connection')
    return findOneQuestion(thread)
  }
  const { check } = prepareCheck(createNewStore(), answer)
  const { checked } = await check()
  expect(checked).toMatchObject({ list: { notChecked: [{ threadId: 'a' }] } })
  isBroken = false
  expect((await check()).checkedIds).toEqual(['a'])
})

test('a paid answer that cannot be used is stored, so the next read of the same day does not pay it again', async () => {
  const store = createNewStore()
  const paidFailure = { outcome: 'failed', reason: 'Claude sent an answer in the wrong format', isPaid: true } as const
  const answer: QuestionFinder = async (thread) => (thread.id === 'a' ? paidFailure : findOneQuestion(thread))
  const first = await prepareCheck(store, answer).check()
  expect(first.checkedIds).toEqual(['c', 'a', 'b'])
  const second = await prepareCheck(store).check()
  expect(second.checkedIds).toEqual([])
  expect(second.checked).toEqual(first.checked)
  expect(second.checked).toMatchObject({ list: { notChecked: [{ threadId: 'a', reason: paidFailure.reason }] } })
  const tomorrow = { readCurrentTime: () => new Date('2026-12-29T10:00:00Z') }
  expect((await prepareCheck(store, findOneQuestion, tomorrow).check()).checkedIds).toEqual(['a'])
})

test.each<[string, FailedAnswer, string[]]>([
  ['Claude refused', CONVERSATION_REFUSED, ['a']],
  ['Claude did not answer', CLAUDE_DID_NOT_ANSWER, ['a']],
  ['is too long', CONVERSATION_TOO_LONG, []],
])('a conversation that %s is not looked at again today', async (_name, failure, askedTomorrow) => {
  const store = createNewStore()
  const answer: QuestionFinder = async (thread) => (thread.id === 'a' ? failure : findOneQuestion(thread))
  await prepareCheck(store, answer).check()
  const second = await prepareCheck(store).check()
  expect(second.checkedIds).toEqual([])
  expect(second.checked).toMatchObject({ list: { notChecked: [{ threadId: 'a', reason: failure.reason }] } })
  const tomorrow = { readCurrentTime: () => new Date('2026-12-29T10:00:00Z') }
  expect((await prepareCheck(store, findOneQuestion, tomorrow).check()).checkedIds).toEqual(askedTomorrow)
})

test('when Claude refuses every conversation, all are sent again the next time', async () => {
  const store = createNewStore()
  const refused = await prepareCheck(store, async () => CONVERSATION_REFUSED).check()
  const { reason } = REFUSED_FOR_UNKNOWN_REASON
  expect(refused.checked).toMatchObject({ list: { notChecked: [{ reason }, { reason }, { reason }] } })
  expect((await prepareCheck(store).check()).checkedIds).toEqual(['c', 'a', 'b'])
})

test('when Claude refuses everything from some moment on, only the answers before it are kept', async () => {
  const store = createNewStore()
  const answer: QuestionFinder = async (thread) => (thread.id === 'c' ? findOneQuestion(thread) : CONVERSATION_REFUSED)
  await prepareCheck(store, answer).check()
  expect((await prepareCheck(store).check()).checkedIds).toEqual(['a', 'b'])
})

test('a failure that would not come again is not stored', async () => {
  const store = createNewStore()
  const answer: QuestionFinder = async () => ({ outcome: 'failed', reason: 'The limit is reached' })
  expect((await prepareCheck(store, answer).check()).checkedIds).toHaveLength(3)
  expect((await prepareCheck(store).check()).checkedIds).toHaveLength(3)
})

test('a thread that another program checked in the meantime is not paid again', async () => {
  const store = createNewStore()
  const manyThreads = ['1', '2', '3', '4', '5', '6', '7'].map((id) => makeThread(id))
  const checkedByOther = manyThreads.slice(-2)
  const answer: QuestionFinder = async (thread) => {
    if (thread.id === '1') await prepareCheck(store).check(checkedByOther)
    return findOneQuestion(thread)
  }
  const { checked, checkedIds } = await prepareCheck(store, answer).check(manyThreads)
  expect(checkedIds).toEqual(['1', '2', '3', '4', '5'])
  if (checked.outcome === 'failed') throw new Error(checked.reason)
  expect(checked.list.items).toHaveLength(manyThreads.length)
})

test.each([
  ['is not paid again on the same day', '2026-12-28T23:59:59Z', ['1', '2', '3', '4', '5']],
  ['is tried again when midnight has passed since', '2026-12-29T00:00:00Z', ['1', '2', '3', '4', '5', '6']],
])('a paid failure of another program in the meantime %s', async (_name, timeOfLaterThreads, checkedIds) => {
  const store = createNewStore()
  const manyThreads = ['1', '2', '3', '4', '5', '6'].map((id) => makeThread(id))
  const paidFailure = { outcome: 'failed', reason: 'Claude sent an answer in the wrong format', isPaid: true } as const
  let now = new Date('2026-12-28T23:59:00Z')
  const answer: QuestionFinder = async (thread) => {
    if (thread.id === '1') {
      const earlier = { readCurrentTime: () => new Date('2026-12-28T23:59:00Z') }
      await prepareCheck(store, async () => paidFailure, earlier).check(manyThreads.slice(-1))
      now = new Date(timeOfLaterThreads)
    }
    return findOneQuestion(thread)
  }
  const checked = await prepareCheck(store, answer, { readCurrentTime: () => now }).check(manyThreads)
  expect(checked.checkedIds).toEqual(checkedIds)
})

test('stops paying when the stored results can no longer be read', async () => {
  const store = createNewStore()
  const failure = { outcome: 'failed', reason: 'The database could not be opened (EACCES)' } as const
  const readChecks = vi.fn(store.readChecks).mockResolvedValue(failure).mockImplementationOnce(store.readChecks)
  const { checked, checkedIds } = await prepareCheck({ ...store, readChecks }).check()
  expect(checkedIds).toEqual([])
  expect(checked).toMatchObject({ list: { notChecked: [failure, failure, failure].map(({ reason }) => ({ reason })) } })
})

test('stops before anything is paid when the stored results cannot be read', async () => {
  const failure = { outcome: 'failed', reason: 'The database could not be opened (EACCES)' } as const
  const { check } = prepareCheck({ ...createNewStore(), readChecks: async () => failure })
  expect(await check()).toEqual({ checked: failure, checkedIds: [] })
})

test('shows results that were paid but not saved, and says so', async () => {
  const failure = { outcome: 'failed', reason: 'The database could not be opened (ENOSPC)' } as const
  const { check, logs } = prepareCheck({ ...createNewStore(), saveCheck: async () => failure })
  expect((await check()).checked).toMatchObject({ outcome: 'checked', list: { items: [{}, {}, {}] } })
  expect(logs).toContainEqual(expect.stringMatching(/^3 results could not be saved.*ENOSPC/))
})
