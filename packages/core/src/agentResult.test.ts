import { expect, test } from 'vite-plus/test'
import { describeRunWithoutDraft, reportAgentRun } from './agentResult.ts'
import type { ListItem } from './list.ts'

const request: ListItem = {
  id: 'a-1 what does the fence cost?',
  threadId: 'a',
  emailId: 'a-1',
  project: 'Solar A',
  askedBy: 'Anna Roth',
  quote: 'What does the fence cost?',
  daysWaiting: 10,
  needsPersonToCheck: false,
  isConfirmed: true,
}

test.each([
  ['end_turn', 'finished without saving a draft'],
  ['tool_use', 'used all its steps'],
  ['max_tokens', 'cut off'],
  ['refusal', 'declined'],
  ['server_timeout', 'server_timeout'],
  [null, 'finished without saving a draft'],
])('explains why there is no draft after %s', (stopReason, explanation) => {
  expect(describeRunWithoutDraft(stopReason)).toContain(explanation)
})

test('shows the next step, who gets a message and why', () => {
  const report = reportAgentRun({
    request,
    result: {
      outcome: 'saved',
      draft: {
        requestId: request.id,
        nextStep: 'ask',
        messages: [
          { to: 'connections@grid.example', copyTo: null, text: 'What does it cost?' },
          { to: 'anna@client-a.example', copyTo: null, text: 'We are asking.' },
        ],
        sources: [],
        reason: 'The price is missing',
      },
    },
  })
  expect(report).toContain('Solar A, 10 days, Anna Roth: "What does the fence cost?"')
  expect(report).toContain('ask, for connections@grid.example and anna@client-a.example')
  expect(report).toContain('The price is missing')
})

test('shows who is in copy', () => {
  const messages = [{ to: 'eva@client-a.example', copyTo: 'anna@client-a.example', text: 'It costs nothing.' }]
  const draft = {
    requestId: request.id,
    nextStep: 'reply' as const,
    messages,
    sources: [],
    reason: 'The price is known',
  }
  expect(reportAgentRun({ request, result: { outcome: 'saved', draft } })).toContain(
    'reply, for eva@client-a.example with a copy to anna@client-a.example',
  )
})

test('shows why a request has no draft', () => {
  const report = reportAgentRun({ request, result: { outcome: 'failed', reason: 'Connection error' } })
  expect(report).toContain('What does the fence cost?')
  expect(report).toContain('no draft: Connection error')
})
