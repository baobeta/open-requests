import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { ACCOUNT_PATH, LIST_PATH, MARKS_PATH, SHOWN_PERSON_HEADER } from '@open-requests/core/localServer'
import { writeMarkWish } from '@open-requests/core/markMessages'
import type { TestBrowser } from './testBrowser.ts'
import { mia, openTestWorld, readAccount, readList, SESSION, tom, waitForFetch, type TestWorld } from './testWorld.ts'

const MANY_THREADS = 200
const EVERYTHING_GONE = { outcome: 'deleted', notice: null }
const PERMISSION_STILL_THERE = {
  outcome: 'deleted',
  notice: expect.stringContaining('myaccount.google.com/permissions'),
}

const PERMISSION_LEFT =
  'The permission of a deleted person is still at Google (503). The person can remove it at myaccount.google.com/permissions'

let world: TestWorld

beforeEach(async () => {
  world = await openTestWorld()
})

afterEach(() => world.close())

const deleteAccount = (browser: TestBrowser) => browser.send(ACCOUNT_PATH, { method: 'DELETE' })

const signInAndFetch = async (account = mia): Promise<TestBrowser> => {
  const { browser } = await world.signInAs(account)
  await waitForFetch(browser)
  return browser
}

const listRevokedTokens = (): string[] =>
  world.google.requests.filter(({ path }) => path === '/revoke').map(({ form }) => form.token ?? '')

test('deleting removes everything of the person, the permission at Google and the session', async () => {
  const browser = await signInAndFetch()
  const other = await signInAndFetch(tom)
  const personId = await world.personIdOf(browser)
  const [question] = (await readList(browser)).items
  const { body } = writeMarkWish({ questionId: question?.id ?? '', mark: { kind: 'answered' }, seenVersion: 0 })
  await browser.send(MARKS_PATH, { method: 'PUT', body })

  const answer = await deleteAccount(browser)
  expect(answer).toMatchObject({ statusCode: 200 })
  expect(answer.json()).toEqual(EVERYTHING_GONE)
  expect(browser.cookies.has(SESSION)).toBe(false)
  expect(listRevokedTokens()).toHaveLength(1)
  expect(await world.people.readConnection(personId)).toEqual({ outcome: 'missing' })
  expect(await world.people.storeOf(personId).readThreads()).toEqual({ outcome: 'read', threads: [] })
  expect(await world.people.storeOf(personId).readMarks()).toEqual({ outcome: 'read', marks: {} })
  expect((await readList(other)).items).toHaveLength(1)
  expect(world.reported).toEqual([])
})

test('the next sign-in of the same account starts empty', async () => {
  const browser = await signInAndFetch()
  const earlierPersonId = await world.personIdOf(browser)
  await deleteAccount(browser)
  const next = await signInAndFetch({ ...mia, threads: [] })
  expect(await world.personIdOf(next)).not.toBe(earlierPersonId)
  expect(await readList(next)).toMatchObject({ threadCount: 0, items: [] })
  expect((await next.open(MARKS_PATH)).json()).toEqual({ outcome: 'read', marks: {} })
})

test('deleting works also when Google cannot be reached, and says what is left to do', async () => {
  const browser = await signInAndFetch()
  const personId = await world.personIdOf(browser)
  world.google.behavior.answers['/revoke'] = { status: 503, body: {} }
  expect((await deleteAccount(browser)).json()).toEqual(PERMISSION_STILL_THERE)
  expect(await world.people.readConnection(personId)).toEqual({ outcome: 'missing' })
  expect(world.reported).toEqual([PERMISSION_LEFT])
})

test('deleting works also when the saved token cannot be opened', async () => {
  const browser = await signInAndFetch()
  const personId = await world.personIdOf(browser)
  await world.server.close()
  world.server = world.createServer({ tokenKey: Buffer.alloc(32, 9).toString('base64') })
  const answer = await world.server.inject({
    url: ACCOUNT_PATH,
    method: 'DELETE',
    headers: {
      host: '127.0.0.1:4310',
      origin: 'http://127.0.0.1:4310',
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      cookie: `${SESSION}=${browser.cookies.get(SESSION)}`,
      [SHOWN_PERSON_HEADER]: personId,
    },
    payload: '{}',
  })
  expect(answer.json()).toEqual(PERMISSION_STILL_THERE)
  expect(listRevokedTokens()).toEqual([])
})

test('a fetch that is still running when its person is deleted writes nothing and reports nothing', async () => {
  world.google.behavior.delayInMilliseconds = 30
  const { browser } = await world.signInAs(mia)
  const personId = await world.personIdOf(browser)
  expect((await readAccount(browser)).mailbox.isFetching).toBe(true)
  expect((await deleteAccount(browser)).json()).toEqual(EVERYTHING_GONE)
  await world.server.close()
  expect(await world.people.storeOf(personId).readThreads()).toEqual({ outcome: 'read', threads: [] })
  expect(await world.people.readConnection(personId)).toEqual({ outcome: 'missing' })
  expect(world.reported).toEqual([])
})

test('a fetch that has read the emails when its person is deleted still saves and reports nothing', async () => {
  const { storeOf } = world.people
  const deletions: unknown[] = []
  let browser: TestBrowser | null = null
  vi.spyOn(world.people, 'storeOf').mockImplementation((personId) => {
    const store = storeOf(personId)
    return {
      ...store,
      saveThreads: async (...threads) => {
        await vi.waitFor(() => expect(browser).not.toBeNull())
        if (browser) deletions.push((await deleteAccount(browser)).json())
        return store.saveThreads(...threads)
      },
    }
  })
  ;({ browser } = await world.signInAs(mia))
  await vi.waitFor(() => expect(deletions).toEqual([EVERYTHING_GONE]))
  await world.server.close()
  expect(world.reported).toEqual([])
})

test('a person without a connection to Gmail can be deleted, and nothing is asked at Google', async () => {
  const browser = await signInAndFetch()
  const personId = await world.personIdOf(browser)
  vi.spyOn(world.people, 'readConnection').mockResolvedValueOnce({ outcome: 'missing' })
  expect((await deleteAccount(browser)).json()).toEqual(EVERYTHING_GONE)
  expect(browser.cookies.has(SESSION)).toBe(false)
  expect(listRevokedTokens()).toEqual([])
  expect(await world.people.storeOf(personId).readThreads()).toEqual({ outcome: 'read', threads: [] })
})

test('a running fetch stops reading Gmail after its person is deleted, also when Google keeps the permission', async () => {
  const [thread] = mia.threads
  if (thread === undefined) throw new Error('No thread')
  const threads = Array.from({ length: MANY_THREADS }, (_, index) => ({ ...thread, id: `thread-${index}` }))
  const readThreadRequests = () => world.google.requests.filter(({ path }) => path.includes('/threads/'))
  world.google.behavior.delayInMilliseconds = 30
  world.google.behavior.answers['/revoke'] = { status: 503, body: {} }
  const { browser } = await world.signInAs({ ...mia, threads })
  await vi.waitFor(() => expect(readThreadRequests()).not.toEqual([]))
  expect((await deleteAccount(browser)).json()).toEqual(PERMISSION_STILL_THERE)
  await world.server.close()
  expect(readThreadRequests().length).toBeLessThan(MANY_THREADS)
  expect(world.reported).toEqual([PERMISSION_LEFT])
})

test.each([
  ['the list', LIST_PATH, 'GET'],
  ['a mark', MARKS_PATH, 'PUT'],
] as const)(
  'a request for %s that is overtaken by the deletion says that the session ended',
  async (_name, path, method) => {
    const browser = await signInAndFetch()
    const [question] = (await readList(browser)).items
    const { body } = writeMarkWish({ questionId: question?.id ?? '', mark: { kind: 'answered' }, seenVersion: 0 })
    const { storeOf, readMailbox, deletePerson } = world.people
    if (method === 'GET')
      vi.spyOn(world.people, 'readMailbox').mockImplementation(async (personId) => {
        await deletePerson(personId)
        return readMailbox(personId)
      })
    else
      vi.spyOn(world.people, 'storeOf').mockImplementation((personId) => {
        const store = storeOf(personId)
        return { ...store, changeMark: (change) => deletePerson(personId).then(() => store.changeMark(change)) }
      })
    const answer = method === 'GET' ? await browser.open(path) : await browser.send(path, { method, body })
    expect(answer).toMatchObject({ statusCode: 401, body: 'Sign in first' })
    expect(world.reported).toEqual([])
  },
)

test('when the database refuses to delete, the person stays signed in and the permission stays', async () => {
  const browser = await signInAndFetch()
  vi.spyOn(world.people, 'deletePerson').mockResolvedValueOnce({ outcome: 'failed', reason: 'The disk is full' })
  expect(await deleteAccount(browser)).toMatchObject({ statusCode: 500 })
  expect(listRevokedTokens()).toEqual([])
  expect((await readAccount(browser)).address).toBe(mia.address)
  expect(world.reported).toEqual([expect.stringContaining('The disk is full')])
})

test('traces of a deleted person are removed from the files of the database', async () => {
  const removeTraces = vi.spyOn(world.people, 'removeTraces')
  const browser = await signInAndFetch()
  expect(removeTraces).not.toHaveBeenCalled()
  await deleteAccount(browser)
  expect(removeTraces).toHaveBeenCalledTimes(1)
})

test('the permission is withdrawn before the traces are removed, so a stop in between leaves none behind', async () => {
  const browser = await signInAndFetch()
  const revokedBefore: number[] = []
  vi.spyOn(world.people, 'removeTraces').mockImplementationOnce(async () => {
    revokedBefore.push(listRevokedTokens().length)
    return { outcome: 'saved' }
  })
  await deleteAccount(browser)
  expect(revokedBefore).toEqual([1])
})

test('traces are removed also when there is no permission to withdraw', async () => {
  const browser = await signInAndFetch()
  const removeTraces = vi.spyOn(world.people, 'removeTraces')
  vi.spyOn(world.people, 'readConnection').mockResolvedValueOnce({ outcome: 'missing' })
  await deleteAccount(browser)
  expect(removeTraces).toHaveBeenCalledTimes(1)
})

test('a person is deleted also when the traces could not be removed, and the terminal says so', async () => {
  const browser = await signInAndFetch()
  vi.spyOn(world.people, 'removeTraces').mockResolvedValueOnce({ outcome: 'failed', reason: 'The disk is full' })
  expect((await deleteAccount(browser)).json()).toEqual(EVERYTHING_GONE)
  expect(listRevokedTokens()).toHaveLength(1)
  expect(world.reported).toEqual([
    'Emails of a deleted person can still be in the files of the database (The disk is full)',
  ])
})

test('nobody can delete without a session', async () => {
  const browser = await signInAndFetch()
  browser.cookies.clear()
  expect(await deleteAccount(browser)).toMatchObject({ statusCode: 401 })
})
