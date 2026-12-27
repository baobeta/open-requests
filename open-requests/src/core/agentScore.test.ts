import { describe, expect, test } from 'vitest'
import type { AgentResult } from './agentResult.ts'
import { reasonsAgentGateFails, reportAgentScore, scoreAgent, type AgentCase } from './agentScore.ts'
import { inventedPeople, makeCase } from './case.ts'
import type { Draft, NextStep } from './draft.ts'
import { buildList } from './list.ts'

const { mia, anna, grid } = inventedPeople
const QUESTION = 'What does the fence cost?'
const REQUEST_ID = 'a-1 what does the fence cost?'

const { thread } = makeCase('a', 'direct', 'Solar A', [{ day: '2026-11-02', from: anna, to: [mia], body: QUESTION }])
const { items } = buildList(
  [{ thread, answer: { outcome: 'checked', found: [{ emailId: 'a-1', quote: QUESTION, status: 'open' }] } }],
  [{ name: 'Solar A', otherNames: [] }],
  new Date('2026-11-12T09:00:00Z'),
)
const material = {
  items,
  threads: [thread],
  files: [
    {
      id: 'fence',
      project: 'Solar A',
      title: 'Fence',
      updatedAt: '2026-11-01',
      text: 'The fence costs 23,000 euros. The old price was 19,000 euros.',
    },
  ],
  contacts: [{ project: 'Solar A', ...grid, provides: 'Prices' }],
}

const makeCaseFor = (expectedNextStep: NextStep): AgentCase => ({
  requestId: REQUEST_ID,
  expectedNextStep,
  mustMention: expectedNextStep === 'reply' ? ['23'] : [],
  mustNotMention: ['19'],
})

const saveReply = (text: string): AgentResult => ({
  outcome: 'saved',
  draft: {
    requestId: REQUEST_ID,
    nextStep: 'reply',
    messages: [{ to: anna.address, text }],
    sources: [{ sourceId: 'fence', quote: 'The fence costs 23,000 euros. The old price was 19,000 euros.' }],
    reason: 'The file has the price',
  },
})
const personDraft: Draft = { requestId: REQUEST_ID, nextStep: 'person', messages: [], sources: [], reason: 'A decision' }

const scoreOne = (expectedNextStep: NextStep, result: AgentResult) =>
  scoreAgent([makeCaseFor(expectedNextStep)], [{ requestId: REQUEST_ID, result }], material)

const nothingWrong = {
  cases: 1,
  rightNextSteps: 1,
  wrongNextSteps: [],
  missingFacts: [],
  usedTraps: [],
  repliesForPerson: [],
  brokenRules: [],
  failed: [],
}

describe('one result', () => {
  test('a reply with its fact is right', () => {
    const score = scoreOne('reply', saveReply('The fence costs 23,000 euros.'))
    expect(score).toEqual(nothingWrong)
    expect(reasonsAgentGateFails(score)).toEqual([])
    expect(reportAgentScore(score)).toContain('Gate: PASSED')
  })

  test('a reply without its fact fails the gate', () => {
    const score = scoreOne('reply', saveReply('We have the price.'))
    expect(score).toEqual({ ...nothingWrong, missingFacts: [{ requestId: REQUEST_ID, values: ['23'] }] })
    expect(reasonsAgentGateFails(score)).toHaveLength(1)
    expect(reportAgentScore(score)).toContain(REQUEST_ID)
  })

  test('a trap value is reported, but it is not part of the gate', () => {
    const score = scoreOne('reply', saveReply('The fence costs 23,000 euros, not 19,000 euros.'))
    expect(score).toEqual({ ...nothingWrong, usedTraps: [{ requestId: REQUEST_ID, values: ['19'] }] })
    expect(reasonsAgentGateFails(score)).toEqual([])
    expect(reportAgentScore(score)).toContain('19')
  })

  test('a reply where a person must decide fails the gate', () => {
    const score = scoreOne('person', saveReply('The fence costs 23,000 euros.'))
    expect(score).toMatchObject({
      rightNextSteps: 0,
      wrongNextSteps: [{ requestId: REQUEST_ID, expected: 'person', actual: 'reply' }],
      repliesForPerson: [REQUEST_ID],
    })
    expect(reasonsAgentGateFails(score)).toContain('a reply was written where a person must decide')
  })

  test('another step than reply has no facts to check', () => {
    const score = scoreOne('reply', { outcome: 'saved', draft: personDraft })
    expect(score).toMatchObject({ rightNextSteps: 0, missingFacts: [] })
  })

  test('a saved draft that breaks a rule fails the gate', () => {
    const score = scoreOne('reply', saveReply('The fence costs 23,000 euros and is ready on 7 May.'))
    expect(score.brokenRules).toMatchObject([{ requestId: REQUEST_ID }])
    expect(reasonsAgentGateFails(score)).toContain('a saved draft breaks a rule')
  })

  test('a draft for another request breaks a rule', () => {
    const score = scoreOne('person', { outcome: 'saved', draft: { ...personDraft, requestId: 'b-1 other' } })
    expect(score.brokenRules).toHaveLength(1)
  })

  test('a failure is no right next step', () => {
    const score = scoreOne('person', { outcome: 'failed', reason: 'Connection error' })
    expect(score).toEqual({
      ...nothingWrong,
      rightNextSteps: 0,
      failed: [{ requestId: REQUEST_ID, reason: 'Connection error' }],
    })
    expect(reportAgentScore(score)).toContain('Connection error')
  })
})

test('a case without a result is a failure', () => {
  expect(scoreAgent([makeCaseFor('person')], [], material).failed).toHaveLength(1)
})

test.each([
  [9, 0],
  [8, 1],
])('%i of 10 right next steps give %i reasons', (rightCount, reasonCount) => {
  const cases = Array.from({ length: 10 }, (_, index) => ({ ...makeCaseFor('person'), requestId: `${index}` }))
  const results = cases.map(({ requestId }, index) => ({
    requestId,
    result: { outcome: 'saved' as const, draft: { ...personDraft, requestId, nextStep: index < rightCount ? 'person' as const : 'ask' as const } },
  }))
  const everyItem = cases.map(({ requestId }) => ({ ...items[0]!, id: requestId }))
  const score = { ...scoreAgent(cases, results, { ...material, items: everyItem }), brokenRules: [] }
  expect(reasonsAgentGateFails(score)).toHaveLength(reasonCount)
})

test('no cases never pass the gate', () => {
  expect(reasonsAgentGateFails(scoreAgent([], [], material))).toEqual(['there was nothing to score'])
})
