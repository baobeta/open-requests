import { expect, test } from 'vite-plus/test'
import { chooseRequests } from './agentChoice.ts'
import type { Draft } from './draft.ts'
import type { ListItem } from './list.ts'

const makeRequest = (id: string, project: string, daysWaiting: number): ListItem => ({
  id,
  threadId: id,
  emailId: id.split(' ')[0] ?? id,
  project,
  askedBy: 'Anna Roth',
  quote: id,
  daysWaiting,
  needsPersonToCheck: false,
  isConfirmed: true,
})
const items = [
  makeRequest('a-1 price', 'Solar A', 3),
  makeRequest('a-1 date', 'Solar A', 3),
  makeRequest('b-1 noise', 'Wind B', 9),
  makeRequest('c-1 permit', 'Wind B', 5),
]
const draftFor = (requestId: string): Draft => ({
  requestId,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason: 'x',
})
const everything = { limit: 10, again: false }

const chosenIds = (...parameters: Parameters<typeof chooseRequests>) => {
  const choice = chooseRequests(...parameters)
  return choice.outcome === 'chosen' ? choice.requests.map(({ id }) => id) : choice.reason
}

test('the longest wait comes first, up to the limit', () => {
  expect(chosenIds(items, [], { ...everything, limit: 3 })).toEqual(['b-1 noise', 'c-1 permit', 'a-1 price'])
})

test('a request with a draft is skipped, and the next one takes its place', () => {
  const choice = chooseRequests(items, [draftFor('b-1 noise')], { ...everything, limit: 1 })
  expect(choice).toMatchObject({ outcome: 'chosen', requests: [{ id: 'c-1 permit' }], withDraftCount: 1 })
})

test('a request with a draft is prepared again on demand', () => {
  expect(chosenIds(items, [draftFor('b-1 noise')], { limit: 1, again: true })).toEqual(['b-1 noise'])
})

test('one project can be chosen without its exact spelling', () => {
  expect(chosenIds(items, [], { ...everything, project: ' wind  b' })).toEqual(['b-1 noise', 'c-1 permit'])
})

test('one request can be chosen by its id, or by the id of its email', () => {
  expect(chosenIds(items, [], { ...everything, request: 'a-1 date' })).toEqual(['a-1 date'])
  expect(chosenIds(items, [], { ...everything, request: 'a-1' })).toEqual(['a-1 price', 'a-1 date'])
})

test('an unknown project or request is explained', () => {
  expect(chosenIds(items, [], { ...everything, project: 'Solar X' })).toContain('Solar A, Wind B')
  expect(chosenIds(items, [], { ...everything, request: 'x-1' })).toContain('"x-1"')
  expect(chosenIds(items, [], { ...everything, project: 'Solar A', request: 'b-1' })).toContain('"b-1"')
})
