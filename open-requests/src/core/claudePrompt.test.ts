import { expect, test } from 'vitest'
import { inventedPeople, makeCase } from './case.ts'
import { describeThread, readClaudeReply } from './claudePrompt.ts'

const { mia, anna } = inventedPeople
const question = { emailId: 'x-1', quote: 'When is the visit?', status: 'open' }
const goodText = JSON.stringify({ questions: [question] })

test('tells Claude who is outside the firm', () => {
  const { thread } = makeCase('x', 'direct', 'Visit', [
    { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' },
    { day: '2026-11-03', from: mia, to: [anna], body: 'I will check.' },
  ])
  const emails = JSON.parse(describeThread(thread)) as { id: string; sender: string }[]
  expect(emails.map(({ id, sender }) => [id, sender])).toEqual([
    ['x-1', 'outside'],
    ['x-2', 'firm'],
  ])
})

test('reads the questions from a complete reply', () => {
  expect(readClaudeReply({ stopReason: 'end_turn', text: goodText })).toEqual({ outcome: 'checked', found: [question] })
})

test.each(['refusal', 'max_tokens', 'schema_enforcement_failed'])('fails with the reason on %s', (stopReason) => {
  expect(readClaudeReply({ stopReason, text: goodText })).toEqual({
    outcome: 'failed',
    reason: `Claude stopped early: ${stopReason}`,
  })
})

test.each([undefined, '', '{"questions": [', '{"questions": [{"quote": 1}]}'])('fails on the unusable text %j', (text) => {
  expect(readClaudeReply({ stopReason: 'end_turn', text }).outcome).toBe('failed')
})
