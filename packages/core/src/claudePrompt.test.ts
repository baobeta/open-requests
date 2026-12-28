import { expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import {
  countBytes,
  countMostTokens,
  describeThread,
  LONGEST_REPLY_IN_TOKENS,
  MOST_TOKENS_ADDED_BY_CLAUDE,
  readClaudeReply,
  SYSTEM_PROMPT,
} from './claudePrompt.ts'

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
  const answer = readClaudeReply(
    makeCase('x', 'direct', subject, emails).thread,
    replyWith(answeredWith(lastEmail, proof)),
  )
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
  const shortQuestion = {
    emailId: 'x-1',
    quote: 'Who pays?',
    answer: { emailId: 'x-2', quote: 'Who pays?' },
    status: 'answered',
  }
  const { thread } = makeCase('x', 'direct', 'Costs', [
    { day: '2026-11-02', from: anna, to: [mia], body: 'Who pays?' },
    { day: '2026-11-03', from: mia, to: [anna], body: 'I will ask.\n> Who pays?' },
  ])
  expect(readClaudeReply(thread, replyWith(shortQuestion))).toMatchObject({ found: [{ status: 'unclear' }] })
})

test.each([
  ['part of the question', 'who pays?', 'Hi Mia, who pays?', 'I will ask.\n> Hi Mia, who pays?'],
  [
    'the question after its sender',
    'Anna Roth wrote: who pays?',
    'Who pays?',
    'I will ask.\nAnna Roth wrote:\n> Who pays?',
  ],
  ['the question as a subject', 'Subject: RE: Who pays?', 'Who pays?', 'I will ask.\nSubject: RE: Who pays?'],
  ['a question in Chinese', '并网费用是多少？', '您好，并网费用是多少？', '我会查一下。\n> 您好，并网费用是多少？'],
  [
    'an older fact in Japanese',
    '前回の計画は三月でした。',
    '前回の計画は三月でした。訪問はいつですか。',
    '確認します。\n> 前回の計画は三月でした。訪問はいつですか。',
  ],
])('%s does not prove an answer', (_name, proof, question, reply) => {
  expect(statusWhenProvenBy(proof, 'Costs', question, reply)).toBe('unclear')
})

test('a reminder from the client, repeated below a reply, does not prove an answer', () => {
  const reminder = 'Reminder: we still need the visit date from you please.'
  const { thread } = makeCase('x', 'holding-reply', 'Visit', [
    { day: '2026-11-02', from: anna, to: [mia], body: VISIT_QUESTION },
    { day: '2026-11-05', from: anna, to: [mia], body: reminder },
    { day: '2026-11-06', from: mia, to: [anna], body: `I will check.\n> ${reminder}` },
  ])
  const answer = readClaudeReply(thread, replyWith(answeredWith('x-3', 'we still need the visit date from you')))
  expect(answer).toEqual(found('unclear'))
})

test('accepts that the client no longer needs an answer', () => {
  const { thread } = makeCase('x', 'answered', 'Visit', [
    { day: '2026-11-02', from: anna, to: [mia], body: VISIT_QUESTION },
    { day: '2026-11-05', from: anna, to: [mia], body: 'Never mind, I found the visit date.' },
  ])
  const answer = readClaudeReply(thread, replyWith(answeredWith('x-2', 'Never mind, I found the visit date.')))
  expect(answer).toEqual(found('answered'))
})

test('older facts repeated below a reply do not prove an answer', () => {
  const question = 'When is the visit? The old plan was 3 October at nine.'
  expect(statusWhenProvenBy('The old plan was 3 October', 'Visit', question, `I will check.\n> ${question}`)).toBe(
    'unclear',
  )
})

test.each(['.', '👍'])('%s alone does not prove an answer', (proof) => {
  expect(statusWhenProvenBy(proof, 'Visit', VISIT_QUESTION, `Hello ${proof}`)).toBe('unclear')
})

test.each([
  ['an option from the question', 'Option B', 'When is the visit?\n- Option A\n- Option B', '- Option B'],
  ['a date from the question', '18 November', 'When is the visit?\n18 November\n19 November', '18 November'],
  [
    'an answer below the repeated question',
    '> When is the visit?\n18 November.',
    VISIT_QUESTION,
    '> When is the visit?\n18 November.',
  ],
  ['a sentence that reuses the words', 'The visit is on 18 November', VISIT_QUESTION, 'The visit is on\n18 November.'],
])('accepts %s', (_name, proof, question, reply) => {
  expect(statusWhenProvenBy(proof, 'Visit', question, reply)).toBe('answered')
})

test('accepts an answer that is quoted from later mail', () => {
  expect(statusWhenProvenBy('No', 'Visit', 'Is it still in November?', 'No', 'Any news?\n> No')).toBe('answered')
})

test.each([
  ['a', 1],
  ['é', 2],
  ['問', 3],
  ['👍', 4],
  ['Fläche für 3 €', 18],
])('the size of %s is counted in bytes, as it is sent', (text, bytes) => {
  expect(countBytes(text)).toBe(bytes)
  expect(countBytes(text)).toBe(Buffer.byteLength(text))
})

test('the highest possible cost of a check counts every byte that is sent and the longest reply', () => {
  const longer = {
    ...thread,
    emails: thread.emails.map((email) => ({ ...email, body: `${email.body}${'問'.repeat(500)}` })),
  }
  const { input, output } = countMostTokens(thread)
  expect(input).toBe(countBytes(SYSTEM_PROMPT) + countBytes(describeThread(thread)) + MOST_TOKENS_ADDED_BY_CLAUDE)
  expect(countMostTokens(longer).input).toBe(input + 3 * 500 * thread.emails.length)
  expect(output).toBe(LONGEST_REPLY_IN_TOKENS)
})

test.each(['refusal', 'max_tokens', 'schema_enforcement_failed'])('fails with the reason on %s', (stopReason) => {
  expect(readClaudeReply(thread, { ...replyWith(openQuestion), stopReason })).toEqual({
    outcome: 'failed',
    reason: `Claude did not finish reading this conversation: ${stopReason}`,
    isPaid: true,
  })
})

test.each([undefined, '', '{"questions": [', '{"questions": [{"quote": 1}]}'])(
  'fails on the unusable text %j',
  (text) => {
    expect(readClaudeReply(thread, { stopReason: 'end_turn', text })).toMatchObject({ outcome: 'failed', isPaid: true })
  },
)
