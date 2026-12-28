import { expect, test } from 'vite-plus/test'
import { draftSchema, type Draft } from './draft.ts'

const draft: Draft = {
  requestId: 'a-1 when is the visit?',
  nextStep: 'reply',
  messages: [{ to: 'anna@client-a.example', copyTo: null, text: 'Hello Anna' }],
  sources: [{ sourceId: 'a-1', quote: 'When is the visit?' }],
  reason: 'The thread has the answer',
}

test('reads a complete draft', () => {
  expect(draftSchema.parse(draft)).toEqual(draft)
})

test.each([
  ['a next step nobody planned', { ...draft, nextStep: 'send' }],
  ['a second recipient in an extra field', { ...draft, messages: [{ ...draft.messages[0], cc: 'eva@other.example' }] }],
  ['a missing reason', { ...draft, reason: undefined }],
])('does not read a draft with %s', (_name, value) => {
  expect(draftSchema.safeParse(value).success).toBe(false)
})

test('reads an old draft that says nothing about a copy as a draft without a copy', () => {
  const oldDraft = { ...draft, messages: [{ to: 'anna@client-a.example', text: 'Hello Anna' }] }
  expect(draftSchema.parse(oldDraft)).toEqual(draft)
})

test('reads a draft with the person who asked in copy', () => {
  const withCopy = {
    ...draft,
    messages: [{ to: 'eva@client-a.example', copyTo: 'anna@client-a.example', text: 'Hello Eva' }],
  }
  expect(draftSchema.parse(withCopy)).toEqual(withCopy)
})
