import { expect, test } from 'vitest'
import { inventedPeople, makeCase } from './case.ts'
import type { Draft } from './draft.ts'
import type { ListItem } from './list.ts'
import { buildPageDrafts, readPageDrafts } from './pageDrafts.ts'
import type { RequestMaterial } from './requestTools.ts'

const { mia, anna } = inventedPeople
const { thread } = makeCase('a', 'direct', 'Heat Pump H', [
  { day: '2026-11-02', from: anna, to: [mia], body: 'Please send us the pipe layout.' },
])

const item: ListItem = {
  id: 'a-1 please send us the pipe layout.',
  threadId: 'a',
  emailId: 'a-1',
  project: 'Heat Pump H',
  askedBy: anna.name,
  quote: 'Please send us the pipe layout.',
  daysWaiting: 18,
  needsPersonToCheck: false,
  isConfirmed: true,
}

const material: RequestMaterial = {
  items: [item],
  threads: [thread],
  files: [
    { id: 'note', project: 'Heat Pump H', title: 'Meeting note', updatedAt: '2026-11-16', text: 'Joris Maas draws the pipe layout. Internal price: secret.' },
    { id: 'other', project: 'Solar A', title: 'Cost sheet', updatedAt: '2026-11-16', text: 'Fence' },
  ],
  contacts: [{ project: 'Heat Pump H', name: 'Joris Maas', address: 'joris@pipe-planning.example', provides: 'Pipe layout' }],
}

const draft: Draft = {
  requestId: item.id,
  nextStep: 'ask',
  messages: [
    { to: 'Anna@client-a.example', text: 'We asked Joris Maas.' },
    { to: 'joris@pipe-planning.example', text: 'Please send us the pipe layout.' },
  ],
  sources: [
    { sourceId: 'note', quote: 'Joris Maas draws the pipe layout.' },
    { sourceId: 'a-1', quote: 'Please send us' },
  ],
  reason: 'Joris Maas has the layout',
}

const build = (change: Partial<Draft> = {}) =>
  buildPageDrafts({ outcome: 'read', drafts: [{ ...draft, ...change }] }, material)

const buildOne = (change: Partial<Draft> = {}) => {
  const result = build(change)
  return result.outcome === 'read' ? result.drafts[0] : undefined
}

test('names the receivers and says who asked', () => {
  expect(buildOne()?.messages).toEqual([
    { name: 'Anna Roth', address: 'anna@client-a.example', hasAsked: true, text: 'We asked Joris Maas.' },
    { name: 'Joris Maas', address: 'joris@pipe-planning.example', hasAsked: false, text: 'Please send us the pipe layout.' },
  ])
})

test('names the file or the email behind each quote, with its day', () => {
  expect(buildOne()?.sources).toEqual([
    { title: 'Meeting note', day: '2026-11-16', quote: 'Joris Maas draws the pipe layout.' },
    { title: 'Email from Anna Roth', day: '2026-11-02T09:00:00Z', quote: 'Please send us' },
  ])
})

test('sends only the quoted words of a file to the page', () => {
  expect(JSON.stringify(build())).not.toContain('secret')
})

test.each(['gone', 'other'])('says when the source "%s" is not in this project', (sourceId) => {
  expect(buildOne({ sources: [{ sourceId, quote: 'Fence' }] })?.sources).toEqual([
    { title: `Source not found: ${sourceId}`, day: null, quote: 'Fence' },
  ])
})

test('shows the address when nobody knows the name', () => {
  expect(buildOne({ messages: [{ to: 'new@client-a.example', text: 'Hello' }] })?.messages).toEqual([
    { name: 'new@client-a.example', address: 'new@client-a.example', hasAsked: false, text: 'Hello' },
  ])
})

test('leaves out a draft for a request that is not on the list', () => {
  expect(build({ requestId: 'old' })).toEqual({ outcome: 'read', drafts: [] })
})

test('passes on that the drafts cannot be read', () => {
  const broken = { outcome: 'broken' as const, reason: 'Not a list' }
  expect(buildPageDrafts(broken, material)).toEqual(broken)
  expect(readPageDrafts(JSON.stringify(broken))).toEqual(broken)
})

test('the page reads the drafts exactly as they were sent', () => {
  expect(readPageDrafts(JSON.stringify(build()))).toEqual(build())
})

test.each(['', '{}', '<html></html>'])('the page treats an answer that is not a set of drafts as broken: "%s"', (text) => {
  expect(readPageDrafts(text)).toEqual({ outcome: 'broken', reason: expect.any(String) })
})
