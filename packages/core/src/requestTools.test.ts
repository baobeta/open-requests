import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import type { Draft } from './draft.ts'
import { buildList, UNSORTED } from './list.ts'
import {
  describeDraftResult,
  describeFoundFiles,
  describeOpenRequests,
  describeRequest,
  findDraftContext,
  type RequestMaterial,
} from './requestTools.ts'
import type { SavedDrafts } from './savedDrafts.ts'

const { mia, anna, paul, greta, grid } = inventedPeople
const COST = 'What does the fence cost?'
const VISIT = 'When is the visit?'

const cases = [
  makeCase('a', 'direct', 'Solar A', [
    { day: '2026-11-02', from: anna, to: [mia], cc: [greta], body: COST },
    { day: '2026-11-03', from: mia, to: [anna], body: 'I will check' },
  ]),
  makeCase('b', 'direct', 'Hello', [{ day: '2026-11-05', from: paul, to: [mia], body: VISIT }]),
]
const { items } = buildList(
  cases.map(({ id, thread }, index) => ({
    thread,
    answer: { outcome: 'checked', found: [{ emailId: `${id}-1`, quote: [COST, VISIT][index] ?? '', status: 'open' }] },
  })),
  [{ name: 'Solar A', otherNames: [] }],
  new Date('2026-11-12T09:00:00Z'),
)
const material: RequestMaterial = {
  items,
  threads: cases.map(({ thread }) => thread),
  files: ['Solar A', 'Wind B', UNSORTED].map((project) => ({
    id: `fence of ${project}`,
    project,
    title: 'Fence',
    updatedAt: '2026-11-01',
    text: 'The fence costs 23,000 euros',
  })),
  contacts: ['Solar A', 'Wind B', UNSORTED].map((project) => ({ project, ...grid, provides: `Prices for ${project}` })),
  roles: [
    { address: anna.address, role: 'client' },
    { address: grid.address, role: 'grid company' },
  ],
}
const COST_ID = 'a-1 what does the fence cost?'
const VISIT_ID = 'b-1 when is the visit?'
const draft: Draft = {
  requestId: COST_ID,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason: 'It needs a decision',
}
const noDrafts: SavedDrafts = { outcome: 'read', drafts: [] }

test('lists who asked what, how long they wait and if a draft exists', () => {
  expect(describeOpenRequests(material, { outcome: 'read', drafts: [draft] })).toEqual({
    outcome: 'found',
    content: {
      requests: [
        {
          requestId: COST_ID,
          project: 'Solar A',
          askedBy: 'Anna Roth',
          question: COST,
          daysWaiting: 10,
          needsPersonToCheck: false,
          hasDraft: true,
        },
        {
          requestId: VISIT_ID,
          project: UNSORTED,
          askedBy: 'Paul Lind',
          question: VISIT,
          daysWaiting: 7,
          needsPersonToCheck: false,
          hasDraft: false,
        },
      ],
    },
  })
})

test('lists the requests of one project, with any capitals', () => {
  expect(describeOpenRequests(material, noDrafts, ' solar a')).toMatchObject({
    content: { requests: [{ requestId: COST_ID }] },
  })
})

test('names the projects with open requests when the chosen one has none', () => {
  expect(describeOpenRequests(material, noDrafts, 'Wind B')).toMatchObject({
    outcome: 'found',
    content: { requests: [], note: expect.stringContaining('Solar A, Unsorted') },
  })
})

test('says that it does not know about drafts when their file is broken', () => {
  expect(describeOpenRequests(material, { outcome: 'broken', reason: 'The file is broken' })).toMatchObject({
    content: {
      requests: [{ hasDraft: null }, { hasDraft: null }],
      note: expect.stringContaining('The file is broken'),
    },
  })
})

test('says which file is broken and what to do', () => {
  expect(describeOpenRequests(material, { outcome: 'broken', reason: 'The file is broken' })).toMatchObject({
    content: { note: expect.stringContaining('Repair or delete data/drafts/drafts.json') },
  })
})

test('shows a request with its whole thread and only the contacts of its project', () => {
  expect(describeRequest(material, COST_ID)).toMatchObject({
    outcome: 'found',
    content: {
      request: { requestId: COST_ID, question: COST, askedInEmail: 'a-1', askedBy: anna },
      thread: [
        { emailId: 'a-1', from: anna, isFromFirm: false, body: COST },
        { emailId: 'a-2', from: mia, isFromFirm: true, body: 'I will check' },
      ],
      contacts: [{ address: grid.address, provides: 'Prices for Solar A' }],
    },
  })
})

test('shows the role of the person who asked, of everybody in the thread and of every contact', () => {
  const client = { ...anna, role: 'client' }
  const colleague = { ...mia, role: 'colleague' }
  expect(describeRequest(material, COST_ID)).toMatchObject({
    content: {
      request: { askedBy: client },
      thread: [
        { from: client, to: [colleague], cc: [{ ...greta, role: 'not known' }] },
        { from: colleague, to: [client] },
      ],
      contacts: [{ ...grid, role: 'grid company' }],
    },
  })
})

test('finds only files of the project, with the id to cite', () => {
  expect(describeFoundFiles(material, COST_ID, 'fence')).toEqual({
    outcome: 'found',
    content: {
      files: [
        { fileId: 'fence of Solar A', title: 'Fence', updatedAt: '2026-11-01', text: 'The fence costs 23,000 euros' },
      ],
    },
  })
})

test('says so when no file has the words', () => {
  expect(describeFoundFiles(material, COST_ID, 'inverter')).toMatchObject({
    content: { files: [], note: expect.stringContaining('Solar A') },
  })
})

test('a request without a known project has no files and no contacts', () => {
  expect(describeFoundFiles(material, VISIT_ID, 'fence')).toMatchObject({
    content: { files: [], note: expect.stringContaining('project of this request is not known') },
  })
  expect(describeRequest(material, VISIT_ID)).toMatchObject({
    content: { contacts: [], note: expect.stringContaining('project of this request is not known') },
  })
})

test('explains an unknown request id', () => {
  const failed = { outcome: 'failed', reasons: [expect.stringContaining('"x"')] }
  expect(describeRequest(material, 'x')).toEqual(failed)
  expect(describeFoundFiles(material, 'x', 'fence')).toEqual(failed)
})

test('collects what is needed to check a draft', () => {
  expect(findDraftContext(material, COST_ID)).toMatchObject({ request: { id: COST_ID }, thread: { id: 'a' } })
  expect(findDraftContext(material, 'x')).toMatchObject({ request: undefined, thread: undefined })
})

test('tells if a draft was saved, or why not', () => {
  expect(describeDraftResult(draft, { outcome: 'saved' })).toMatchObject({
    outcome: 'found',
    content: { savedDraftFor: COST_ID },
  })
  expect(describeDraftResult(draft, { outcome: 'failed', reason: 'The disk is full' })).toEqual({
    outcome: 'failed',
    reasons: ['The draft was not saved. The disk is full'],
  })
})
