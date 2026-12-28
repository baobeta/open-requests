import { expect, test } from 'vitest'
import { inventedPeople, makeCase } from './case.ts'
import type { Draft } from './draft.ts'
import type { ListItem } from './list.ts'
import { buildPageDrafts, findDraft, findHelper, findRoleOnPage, NO_DRAFTS, readPageDrafts } from './pageDrafts.ts'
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
    { id: 'note', project: 'Heat Pump H', title: 'Meeting note', updatedAt: '2026-11-16', text: 'We do not know if Joris Maas draws the pipe layout. He was asked.\nInternal price: secret.' },
    { id: 'other', project: 'Solar A', title: 'Cost sheet', updatedAt: '2026-11-16', text: 'Fence' },
  ],
  contacts: [{ project: 'Heat Pump H', name: 'Joris Maas', address: 'joris@pipe-planning.example', provides: 'Pipe layout' }],
  roles: [],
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

test('names the file or the email behind each quote, with its day and everything the quoted line says', () => {
  expect(buildOne()?.sources).toEqual([
    {
      title: 'Meeting note',
      day: '2026-11-16',
      passages: [{ before: 'We do not know if ', question: 'Joris Maas draws the pipe layout.', after: ' He was asked.' }],
    },
    {
      title: 'Email from Anna Roth',
      day: '2026-11-02T09:00:00Z',
      passages: [{ before: '', question: 'Please send us', after: ' the pipe layout.' }],
    },
  ])
})

test.each([
  ['note', 'Meeting note', 'Meeting note'],
  ['a-1', 'Email from Anna Roth', 'Heat Pump H'],
])('a quote from the title of %s is shown too', (sourceId, title, quote) => {
  expect(buildOne({ sources: [{ sourceId, quote }] })?.sources).toMatchObject([
    { title, passages: [{ before: '', question: quote, after: '' }] },
  ])
})

test('says when a source has changed and no longer has the quoted words', () => {
  expect(buildOne({ sources: [{ sourceId: 'note', quote: 'Fence' }] })?.sources).toEqual([
    { title: 'No longer in this source: Meeting note', day: '2026-11-16', passages: [{ before: '', question: 'Fence', after: '' }] },
  ])
})

test('sends only the quoted lines of a file to the page', () => {
  expect(JSON.stringify(build())).not.toContain('secret')
})

test.each(['gone', 'other'])('says when the source "%s" is not in this project', (sourceId) => {
  expect(buildOne({ sources: [{ sourceId, quote: 'Fence' }] })?.sources).toEqual([
    { title: `Source not found: ${sourceId}`, day: null, passages: [{ before: '', question: 'Fence', after: '' }] },
  ])
})

test('shows the address when nobody knows the name', () => {
  expect(buildOne({ messages: [{ to: 'new@client-a.example', text: 'Hello' }] })?.messages).toEqual([
    { name: 'new@client-a.example', address: 'new@client-a.example', hasAsked: false, text: 'Hello' },
  ])
})

test('counts a draft for a request that is not on the list instead of showing it', () => {
  expect(build({ requestId: 'old' })).toEqual({ outcome: 'read', drafts: [], unlistedCount: 1 })
  expect(build()).toMatchObject({ drafts: [{ requestId: item.id }], unlistedCount: 0 })
})

test('says which file is broken and what to do', () => {
  const broken = buildPageDrafts({ outcome: 'broken', reason: 'Not a list' }, material)
  expect(broken).toEqual({ outcome: 'broken', reason: expect.stringMatching(/^Not a list\. .*delete drafts\/drafts\.json/i) })
  expect(readPageDrafts(JSON.stringify(broken))).toEqual(broken)
})

test('the page reads the drafts exactly as they were sent', () => {
  expect(readPageDrafts(JSON.stringify(build()))).toEqual(build())
})

test.each(['', '{}', '<html></html>'])('the page treats an answer that is not a set of drafts as broken: "%s"', (text) => {
  expect(readPageDrafts(text)).toEqual({ outcome: 'broken', reason: expect.stringContaining('npm start') })
})

const materialWithRoles: RequestMaterial = {
  ...material,
  roles: [
    { address: 'Anna@Client-A.example', role: 'client' },
    { address: 'joris@pipe-planning.example', role: 'outside partner' },
    { address: 'clara@notary.example', role: 'notary' },
  ],
}

test('the page knows the role of the person who asked and of each receiver, and of nobody else', () => {
  const drafts = buildPageDrafts({ outcome: 'read', drafts: [draft] }, materialWithRoles)
  expect(findRoleOnPage(drafts, 'anna@client-a.example')).toBe('client')
  expect(findRoleOnPage(drafts, 'joris@pipe-planning.example')).toBe('outside partner')
  expect(findRoleOnPage(drafts, 'mia@firm.example')).toBe('colleague')
  expect(JSON.stringify(drafts)).not.toContain('clara@notary.example')
  expect(readPageDrafts(JSON.stringify(drafts))).toEqual(drafts)
})

test('the page knows the role of the person who asked when there is no draft or the drafts are broken', () => {
  const withoutDrafts = buildPageDrafts({ outcome: 'read', drafts: [] }, materialWithRoles)
  const broken = buildPageDrafts({ outcome: 'broken', reason: 'Not a list' }, materialWithRoles)
  expect(findRoleOnPage(withoutDrafts, 'anna@client-a.example')).toBe('client')
  expect(findRoleOnPage(broken, 'anna@client-a.example')).toBe('client')
})

test('nothing is said about a role that is not known', () => {
  expect(findRoleOnPage(NO_DRAFTS, 'anna@client-a.example')).toBeNull()
})

test('finds the draft of a question and the person who can help', () => {
  const found = findDraft(build(), item.id)
  expect(found?.reason).toBe(draft.reason)
  expect(found && findHelper(found)?.name).toBe('Joris Maas')
  expect(findDraft(build(), 'another question')).toBeUndefined()
  expect(findDraft({ outcome: 'broken', reason: 'Not a list' }, item.id)).toBeUndefined()
})

test('nobody is named as the helper of a reply', () => {
  expect(findHelper({ requestId: 'a', nextStep: 'reply', messages: [{ name: 'New', address: 'new@client-a.example', hasAsked: false, text: 'Hello' }], sources: [], reason: '' })).toBeUndefined()
})
