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

const VISIT_QUESTION = 'When is the visit?'

const statusWhenProvenBy = (proof: string, subject: string, question: string, ...laterBodies: string[]) => {
  const emails = [question, ...laterBodies].map((body, index) => ({
    day: `2026-11-0${index + 2}`,
    from: index === 0 ? anna : mia,
    to: [index === 0 ? mia : anna],
    body,
  }))
  const lastEmail = `x-${emails.length}`
  const answer = readClaudeReply(makeCase('x', 'direct', subject, emails).thread, replyWith(answeredWith(lastEmail, proof)))
  return answer.outcome === 'checked' ? answer.found[0]?.status : answer.outcome
}

test.each([
  ['with > marks', 'I will check.\n> When is the visit?'],
  ['with new line breaks', 'I will check.\n> When is\nthe visit?'],
  ['without any marks', 'I will check.\n\nFrom: Anna Roth\nSent: 2 November\n\nWhen is the visit?\nAnna'],
  ['with formatting', 'I will check.\n&gt; *When is the visit?*'],
  ['in a new sentence', 'You asked: when is the visit? I will find out.'],
])('the question itself, repeated %s, does not prove an answer', (_name, reply) => {
  expect(statusWhenProvenBy(VISIT_QUESTION, 'Visit', VISIT_QUESTION, reply)).toBe('unclear')
})

test('a question from the subject line does not prove its own answer', () => {
  const reply = 'I will check.\n\nFrom: Anna Roth\nSubject: When is the visit?\n\nThanks, Anna'
  expect(statusWhenProvenBy(VISIT_QUESTION, VISIT_QUESTION, 'Thanks, Anna', reply)).toBe('unclear')
})

test('a very short question does not prove its own answer', () => {
  const shortQuestion = { emailId: 'x-1', quote: 'Who pays?', answer: { emailId: 'x-2', quote: 'Who pays?' }, status: 'answered' }
  const { thread } = makeCase('x', 'direct', 'Costs', [
    { day: '2026-11-02', from: anna, to: [mia], body: 'Who pays?' },
    { day: '2026-11-03', from: mia, to: [anna], body: 'I will ask.\n> Who pays?' },
  ])
  expect(readClaudeReply(thread, replyWith(shortQuestion))).toMatchObject({ found: [{ status: 'unclear' }] })
})

test('older facts repeated below a reply do not prove an answer', () => {
  const question = 'When is the visit? The old plan was 3 October at nine.'
  expect(statusWhenProvenBy('The old plan was 3 October', 'Visit', question, `I will check.\n> ${question}`)).toBe('unclear')
})

test.each(['.', '👍'])('%s alone does not prove an answer', (proof) => {
  expect(statusWhenProvenBy(proof, 'Visit', VISIT_QUESTION, `Hello ${proof}`)).toBe('unclear')
})

test.each([
  ['an option from the question', 'Option B', 'When is the visit?\n- Option A\n- Option B', '- Option B'],
  ['a date from the question', '18 November', 'When is the visit?\n18 November\n19 November', '18 November'],
  ['an answer below the repeated question', '> When is the visit?\n18 November.', VISIT_QUESTION, '> When is the visit?\n18 November.'],
  ['a sentence that reuses the words', 'The visit is on 18 November', VISIT_QUESTION, 'The visit is on\n18 November.'],
])('accepts %s', (_name, proof, question, reply) => {
  expect(statusWhenProvenBy(proof, 'Visit', question, reply)).toBe('answered')
})

test('accepts an answer that is quoted from later mail', () => {
  expect(statusWhenProvenBy('No', 'Visit', 'Is it still in November?', 'No', 'Any news?\n> No')).toBe('answered')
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
