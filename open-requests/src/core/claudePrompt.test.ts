import { expect, test } from 'vitest'
import { inventedPeople, makeCase } from './case.ts'
import { describeThread, readClaudeReply } from './claudePrompt.ts'

const { mia, anna } = inventedPeople
const { thread } = makeCase('x', 'direct', 'Visit', [
  { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit? And who pays?' },
  { day: '2026-11-03', from: mia, to: [anna], body: 'The visit is on\n18 November.' },
])
const openQuestion = { emailId: 'x-1', quote: 'When is the visit?', answer: null, status: 'open' }
const answeredWith = (emailId: string, quote: string) => ({
  ...openQuestion,
  answer: { emailId, quote },
  status: 'answered',
})
const replyWith = (question: object) => ({ stopReason: 'end_turn', text: JSON.stringify({ questions: [question] }) })

test('tells Claude who is outside the firm', () => {
  const { thread } = makeCase('x', 'direct', 'Visit', [
    { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' },
    { day: '2026-11-03', from: mia, to: [anna], body: 'I will check.' },
  ])
  const emails = JSON.parse(describeThread(thread)) as { id: string; from: string }[]
  expect(emails.map(({ id, from }) => [id, from])).toEqual([
    ['x-1', 'Anna Roth (outside)'],
    ['x-2', 'Mia Berg (firm)'],
  ])
})

test('tells Claude which recipients are outside the firm', () => {
  const { thread } = makeCase('x', 'direct', 'Visit', [
    { day: '2026-11-02', from: anna, to: [inventedPeople.paul], cc: [mia], body: 'When is the visit?' },
  ])
  expect(JSON.parse(describeThread(thread))).toMatchObject([
    { from: 'Anna Roth (outside)', to: ['Paul Lind (outside)'], copied: ['Mia Berg (firm)'] },
  ])
})

const found = (status: string) => ({
  outcome: 'checked',
  found: [{ emailId: 'x-1', quote: 'When is the visit?', status }],
})

test('reads the questions from a complete reply', () => {
  expect(readClaudeReply(thread, replyWith(openQuestion))).toEqual(found('open'))
})

test('accepts an answer whose words are in a later email', () => {
  expect(readClaudeReply(thread, replyWith(answeredWith('x-2', 'the visit is on 18 November.')))).toEqual(
    found('answered'),
  )
})

test.each([
  ['the answer has no words', { ...openQuestion, status: 'answered' }],
  ['the words are empty', answeredWith('x-2', ' ')],
  ['nobody wrote the words', answeredWith('x-2', 'The visit is on Monday.')],
  ['the words are in the question itself', answeredWith('x-1', 'And who pays?')],
  ['the email does not exist', answeredWith('x-9', 'The visit is on 18 November.')],
])('keeps an answered question on the list when %s', (_name, question) => {
  expect(readClaudeReply(thread, replyWith(question))).toEqual(found('unclear'))
})

const { thread: threadWithOldMail } = makeCase('x', 'direct', 'Visit', [
  { day: '2026-11-02', from: anna, to: [mia], body: 'Option A or option B?\nWhen is the visit?' },
  { day: '2026-11-03', from: mia, to: [anna], body: 'Option B.\n\nAnna Roth wrote:\n> Option A or option B?\n> When is the visit?' },
  { day: '2026-11-04', from: anna, to: [mia], body: 'Thanks.\n\nMia Berg wrote:\n> Option B.' },
])

test.each([
  ['the question, repeated below the reply', 'When is the visit?'],
  ['only a full stop', '.'],
])('keeps a question on the list when the proof is %s', (_name, quote) => {
  expect(readClaudeReply(threadWithOldMail, replyWith(answeredWith('x-2', quote)))).toEqual(found('unclear'))
})

test.each(['x-2', 'x-3'])('accepts an answer that is repeated in later mail, quoted from %s', (emailId) => {
  expect(readClaudeReply(threadWithOldMail, replyWith(answeredWith(emailId, 'Option B')))).toEqual(found('answered'))
})

test.each(['refusal', 'max_tokens', 'schema_enforcement_failed'])('fails with the reason on %s', (stopReason) => {
  expect(readClaudeReply(thread, { ...replyWith(openQuestion), stopReason })).toEqual({
    outcome: 'failed',
    reason: `Claude did not finish reading this thread: ${stopReason}`,
  })
})

test.each([undefined, '', '{"questions": [', '{"questions": [{"quote": 1}]}'])('fails on the unusable text %j', (text) => {
  expect(readClaudeReply(thread, { stopReason: 'end_turn', text }).outcome).toBe('failed')
})
