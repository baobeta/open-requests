import type Anthropic from '@anthropic-ai/sdk'
import { expect, test, vi } from 'vitest'
import { inventedPeople, makeCase } from '../core/case.ts'
import { createClaudeFinder } from './finders.ts'

const { mia, anna } = inventedPeople
const { thread } = makeCase('x', 'direct', 'Visit', [
  { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit?' },
])
const question = { emailId: 'x-1', quote: 'When is the visit?', status: 'open' }

const fakeClient = (stopReason: string, text: string) => {
  const create = vi.fn(async () => ({
    stop_reason: stopReason,
    content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }],
    usage: { input_tokens: 900, output_tokens: 80 },
  }))
  return { create, client: { messages: { create } } as unknown as Pick<Anthropic, 'messages'> }
}

test('sends the thread to the chosen model and returns its questions', async () => {
  const { client, create } = fakeClient('end_turn', JSON.stringify({ questions: [question] }))
  const answer = await createClaudeFinder(client, 'some-model', vi.fn())(thread)
  expect(answer).toEqual({ outcome: 'checked', found: [question] })
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ model: 'some-model' }))
})

test('counts the tokens of a reply that was cut off', async () => {
  const reportTokens = vi.fn()
  const { client } = fakeClient('max_tokens', '{"questions": [')
  const answer = await createClaudeFinder(client, 'some-model', reportTokens)(thread)
  expect(answer.outcome).toBe('failed')
  expect(reportTokens).toHaveBeenCalledWith({ input: 900, output: 80 })
})
