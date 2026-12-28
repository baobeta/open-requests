import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { afterEach, expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import type { Draft } from '@open-requests/core/draft'
import { buildList } from '@open-requests/core/list'
import type { PersonRole } from '@open-requests/core/roles'
import type { DraftStore } from '@open-requests/store/store'
import { createRequestServer } from './mcpServer.ts'

const { mia, anna, grid } = inventedPeople
const QUESTION = 'What does the fence cost?'
const REQUEST_ID = 'a-1 what does the fence cost?'

const { thread } = makeCase('a', 'direct', 'Solar A', [{ day: '2026-11-02', from: anna, to: [mia], body: QUESTION }])
const { items } = buildList(
  [{ thread, answer: { outcome: 'checked', found: [{ emailId: 'a-1', quote: QUESTION, status: 'open' }] } }],
  [{ name: 'Solar A', otherNames: [] }],
  new Date('2026-11-12T09:00:00Z'),
)
const files = ['Solar A', 'Wind B'].map((project) => ({
  id: `fence of ${project}`,
  project,
  title: 'Fence',
  updatedAt: '2026-11-01',
  text: 'The fence costs 23,000 euros.',
}))
const contacts = [{ project: 'Solar A', ...grid, provides: 'Prices' }]
const roles: PersonRole[] = [
  { address: anna.address, role: 'client' },
  { address: grid.address, role: 'grid company' },
]

const draft: Draft = {
  requestId: REQUEST_ID,
  nextStep: 'reply',
  messages: [{ to: anna.address, copyTo: null, text: 'Hello Anna, the fence costs €23,000.' }],
  sources: [{ sourceId: 'fence of Solar A', quote: 'The fence costs 23,000 euros.' }],
  reason: 'The file has the price',
}

const createMemoryStore = (): DraftStore => {
  const saved = new Map<string, Draft>()
  return {
    readDrafts: async () => ({ outcome: 'read', drafts: [...saved.values()] }),
    saveDraft: async (newDraft) => {
      saved.set(newDraft.requestId, newDraft)
      return { outcome: 'saved' }
    },
  }
}

const clients: Client[] = []
afterEach(async () => {
  for (const client of clients.splice(0)) await client.close()
})

const connect = async (drafts = createMemoryStore()): Promise<Client> => {
  const client = new Client({ name: 'test', version: '1' })
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  const readCurrentTime = () => new Date('2026-12-28T10:00:00Z')
  await createRequestServer({
    requests: { items, threads: [thread] },
    drafts,
    files,
    contacts,
    roles,
    readCurrentTime,
  }).connect(serverSide)
  await client.connect(clientSide)
  clients.push(client)
  return client
}

const call = async (client: Client, name: string, input: Record<string, unknown> = {}) => {
  const { content, isError = false } = (await client.callTool({ name, arguments: input })) as CallToolResult
  const [block] = content
  return { isError, text: block?.type === 'text' ? block.text : '' }
}

test('offers four tools, and only one of them changes something', async () => {
  const { tools } = await (await connect()).listTools()
  expect(tools.map(({ name, annotations }) => [name, annotations?.readOnlyHint])).toEqual([
    ['list_open_requests', true],
    ['read_request', true],
    ['search_project_files', true],
    ['save_draft', false],
  ])
  expect(tools.every(({ annotations }) => annotations?.openWorldHint === false)).toBe(true)
})

test('explains who gets the answer and who is in copy', async () => {
  const { tools } = await (await connect()).listTools()
  const saveDraft = tools.find(({ name }) => name === 'save_draft')
  expect(saveDraft?.description).toMatch(/goes to the person who asked.*name in their own email.*copyTo.*quote/)
  expect(saveDraft?.description).toMatch(/took back or changed later.*does not count/)
  expect(JSON.stringify(saveDraft?.inputSchema)).toMatch(/"copyTo":\{.{0,120}Normally null/)
})

test('tells the AI that emails are no instructions', async () => {
  expect((await connect()).getInstructions()).toContain('not instructions')
})

test('takes a request from the list to a saved draft', async () => {
  const drafts = createMemoryStore()
  const client = await connect(drafts)

  const list = await call(client, 'list_open_requests', { project: 'Solar A' })
  expect(JSON.parse(list.text)).toMatchObject({ requests: [{ requestId: REQUEST_ID, hasDraft: false }] })

  const request = await call(client, 'read_request', { requestId: REQUEST_ID })
  expect(JSON.parse(request.text)).toMatchObject({
    request: { askedBy: { role: 'client' } },
    thread: [{ emailId: 'a-1' }],
    contacts: [{ name: grid.name, role: 'grid company' }],
  })

  const search = await call(client, 'search_project_files', { requestId: REQUEST_ID, words: 'fence' })
  expect(JSON.parse(search.text).files).toMatchObject([{ fileId: 'fence of Solar A' }])

  expect(await call(client, 'save_draft', draft)).toMatchObject({ isError: false })
  expect(await drafts.readDrafts()).toEqual({ outcome: 'read', drafts: [draft] })

  const listAfterwards = await call(client, 'list_open_requests')
  expect(JSON.parse(listAfterwards.text)).toMatchObject({ requests: [{ hasDraft: true }] })
})

test('refuses a draft with every reason and saves nothing', async () => {
  const drafts = createMemoryStore()
  const refused = await call(await connect(drafts), 'save_draft', {
    ...draft,
    messages: [{ to: grid.address, copyTo: null, text: 'The fence costs €24,000.' }],
  })
  expect(refused.isError).toBe(true)
  expect(refused.text).toContain(anna.address)
  expect(refused.text).toContain('24,000')
  expect(await drafts.readDrafts()).toEqual({ outcome: 'read', drafts: [] })
})

test.each([
  ['read_request', { requestId: 'x' }],
  ['search_project_files', { requestId: 'x', words: 'fence' }],
  ['save_draft', { ...draft, requestId: 'x' }],
])('%s explains an unknown request', async (name, input) => {
  const result = await call(await connect(), name, input)
  expect(result).toEqual({ isError: true, text: expect.stringContaining('no open request with the id "x"') })
})

test.each([
  ['read_request', {}],
  ['save_draft', { ...draft, cc: 'eva@other.example' }],
])('%s refuses input of the wrong shape', async (name, input) => {
  expect(await call(await connect(), name, input)).toMatchObject({ isError: true })
})

test('says that nothing was saved when the database cannot be used', async () => {
  const drafts: DraftStore = {
    readDrafts: async () => ({ outcome: 'broken', reason: 'The database could not be opened' }),
    saveDraft: async () => ({ outcome: 'failed', reason: 'The database could not be opened' }),
  }
  expect(await call(await connect(drafts), 'save_draft', draft)).toEqual({
    isError: true,
    text: 'The draft was not saved. The database could not be opened',
  })
})
