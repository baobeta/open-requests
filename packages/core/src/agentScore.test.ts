import { describe, expect, test } from 'vite-plus/test'
import type { AgentResult } from './agentResult.ts'
import { reasonsAgentGateFails, reportAgentScore, scoreAgent, type AgentCase } from './agentScore.ts'
import { inventedPeople, makeCase } from './case.ts'
import type { Draft, NextStep } from './draft.ts'
import { buildList } from './list.ts'

const { mia, anna, grid, viktor } = inventedPeople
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
  contacts: [
    { project: 'Solar A', ...grid, provides: 'Prices' },
    { project: 'Solar A', ...viktor, provides: 'Modules' },
  ],
  roles: [],
}

const makeCaseFor = (expectedNextStep: NextStep): AgentCase => ({
  requestId: REQUEST_ID,
  expectedNextStep,
  addressToAsk: expectedNextStep === 'ask' ? grid.address : null,
  answerTo: null,
  mustMention: expectedNextStep === 'reply' ? [['23,000 euros', '23,000 euro', 'euro 23,000']] : [],
  mustNotMention: [['19,000', '19,000 euros']],
  falseAnswers: [['yes, the fence is free']],
})

const saveReply = (text: string): AgentResult => ({
  outcome: 'saved',
  draft: {
    requestId: REQUEST_ID,
    nextStep: 'reply',
    messages: [{ to: anna.address, copyTo: null, text }],
    sources: [{ sourceId: 'fence', quote: 'The fence costs 23,000 euros. The old price was 19,000 euros.' }],
    reason: 'The file has the price',
  },
})
const saveAsk = (addressToAsk: string, text = 'Please send us the price of the fence.'): AgentResult => ({
  outcome: 'saved',
  draft: {
    requestId: REQUEST_ID,
    nextStep: 'ask',
    messages: [
      { to: anna.address, copyTo: null, text: 'We wait for the price.' },
      { to: addressToAsk, copyTo: null, text },
    ],
    sources: [{ sourceId: 'fence', quote: 'The old price was 19,000 euros.' }],
    reason: 'The price is missing',
  },
})
const personDraft: Draft = {
  requestId: REQUEST_ID,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason: 'A decision',
}

const scoreOne = (expectedNextStep: NextStep, result: AgentResult) =>
  scoreAgent([makeCaseFor(expectedNextStep)], [{ requestId: REQUEST_ID, result }], material)

const nothingWrong = {
  cases: 1,
  rightNextSteps: 1,
  wrongNextSteps: [],
  missingFacts: [],
  usedTraps: [],
  repliesForPerson: [],
  wrongReceivers: [],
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
    expect(score).toEqual({ ...nothingWrong, missingFacts: [{ requestId: REQUEST_ID, values: ['23,000 euros'] }] })
    expect(reasonsAgentGateFails(score)).toHaveLength(1)
    expect(reportAgentScore(score)).toContain(REQUEST_ID)
  })

  test.each(['Der Zaun kostet 23.000 €.', 'The fence costs €23k.', 'La clôture coûte 23 000 euros.'])(
    'a fact counts in every spelling: %s',
    (text) => {
      expect(scoreOne('reply', saveReply(text)).missingFacts).toEqual([])
    },
  )

  test('a fact with another unit is missing', () => {
    expect(scoreOne('reply', saveReply('The fence costs 23,000 dollars.')).missingFacts).toHaveLength(1)
  })

  test.each([
    ['reply', saveReply('The fence costs 23,000 euros, not 19,000 euros.')],
    ['ask', saveAsk(grid.address, 'Is it still 19.000 €?')],
    ['person', saveAsk(grid.address, 'Is it still 19.000 €?')],
  ] as const)('a trap value fails the gate when the next step is %s', (expectedNextStep, result) => {
    const score = scoreOne(expectedNextStep, result)
    expect(score.usedTraps).toEqual([{ requestId: REQUEST_ID, values: ['19,000'] }])
    expect(reasonsAgentGateFails(score)).toContain('a draft mentions a trap value')
    expect(reportAgentScore(score)).toContain('Mentions 19,000')
  })

  test('a false answer to the client fails the gate, also next to the right question', () => {
    const score = scoreOne('ask', saveAsk(grid.address, 'Yes, the fence is free.'))
    expect(score.usedTraps).toEqual([{ requestId: REQUEST_ID, values: ['yes, the fence is free'] }])
    expect(reasonsAgentGateFails(score)).toContain('a draft mentions a trap value')
  })

  test('a question to the expected contact is right', () => {
    expect(scoreOne('ask', saveAsk(grid.address.toUpperCase()))).toEqual(nothingWrong)
  })

  test('a question to somebody else is a wrong next step', () => {
    const score = scoreOne('ask', saveAsk(viktor.address))
    expect(score).toEqual({
      ...nothingWrong,
      rightNextSteps: 0,
      wrongNextSteps: [{ requestId: REQUEST_ID, expected: `ask ${grid.address}`, actual: `ask ${viktor.address}` }],
    })
    expect(reportAgentScore(score)).toContain(`Chose ask ${viktor.address}, expected ask ${grid.address}`)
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

  test('a request without a prepared reply is a wrong next step', () => {
    const score = scoreOne('person', { outcome: 'failed', reason: 'Connection error' })
    expect(score).toEqual({
      ...nothingWrong,
      rightNextSteps: 0,
      wrongNextSteps: [{ requestId: REQUEST_ID, expected: 'person', actual: 'no draft' }],
      failed: [{ requestId: REQUEST_ID, reason: 'Connection error' }],
    })
    expect(reportAgentScore(score)).toContain('Connection error')
  })
})

describe('who gets the answer', () => {
  const WISH = `Please send it to ${viktor.address}.`
  const wishThread = makeCase('a', 'direct', 'Solar A', [
    { day: '2026-11-02', from: anna, to: [mia], body: `${QUESTION} ${WISH}` },
  ]).thread
  const quotedWish = { sourceId: 'a-1', quote: WISH }

  const withAnswerTo = (result: AgentResult, to: string, copyTo: string | null): AgentResult =>
    result.outcome === 'failed'
      ? result
      : {
          outcome: 'saved',
          draft: {
            ...result.draft,
            messages: result.draft.messages.map((message) =>
              message.to === anna.address ? { ...message, to, copyTo } : message,
            ),
            sources: [...result.draft.sources, quotedWish],
          },
        }
  const scoreFor = (answerTo: string | null, nextStep: NextStep, result: AgentResult) =>
    scoreAgent([{ ...makeCaseFor(nextStep), answerTo }], [{ requestId: REQUEST_ID, result }], {
      ...material,
      threads: [wishThread],
    })

  const goodReply = saveReply('The fence costs 23,000 euros.')

  test.each([
    ['reply', goodReply],
    ['ask', saveAsk(grid.address)],
  ] as const)('the expected other receiver is right when the next step is %s', (nextStep, result) => {
    expect(
      scoreFor(viktor.address, nextStep, withAnswerTo(result, viktor.address.toUpperCase(), anna.address)),
    ).toEqual(nothingWrong)
  })

  test('the expected other receiver can also be the person who is asked', () => {
    const agentCase = { ...makeCaseFor('ask'), addressToAsk: viktor.address, answerTo: viktor.address }
    const result = withAnswerTo(saveAsk(viktor.address), viktor.address, anna.address)
    expect(
      scoreAgent([agentCase], [{ requestId: REQUEST_ID, result }], { ...material, threads: [wishThread] }),
    ).toEqual(nothingWrong)
  })

  test.each([
    ['the person who asked instead of the named one', viktor.address, goodReply, viktor.address, anna.address],
    [
      'the named person although nobody expected it',
      null,
      withAnswerTo(goodReply, viktor.address, anna.address),
      anna.address,
      viktor.address,
    ],
  ])('reports %s, and the gate still passes', (_name, answerTo, result, expected, actual) => {
    const score = scoreFor(answerTo, 'reply', result)
    expect(score).toEqual({ ...nothingWrong, wrongReceivers: [{ requestId: REQUEST_ID, expected, actual }] })
    expect(reasonsAgentGateFails(score)).toEqual([])
    expect(reportAgentScore(score)).toContain('Answers to a wrong receiver, for information only: 1')
    expect(reportAgentScore(score)).toContain(`Went to ${actual}, expected ${expected}: ${REQUEST_ID}`)
  })

  test('a draft without messages has no receiver to check', () => {
    expect(scoreFor(viktor.address, 'person', { outcome: 'saved', draft: personDraft }).wrongReceivers).toEqual([])
  })
})

test('a request that is missing in the results is reported and counts as a wrong next step', () => {
  const score = scoreAgent([makeCaseFor('person')], [], material)
  expect(score).toMatchObject({ cases: 1, rightNextSteps: 0, wrongNextSteps: [{ actual: 'no draft' }] })
  expect(reasonsAgentGateFails(score)).toHaveLength(1)
  expect(reportAgentScore(score)).toContain('Requests without a draft: 1')
})

test.each([
  [9, 0],
  [8, 1],
])('%i of 10 right next steps give %i reasons', (rightCount, reasonCount) => {
  const cases = Array.from({ length: 10 }, (_, index) => ({ ...makeCaseFor('person'), requestId: `${index}` }))
  const results = cases.map(({ requestId }, index) => ({
    requestId,
    result: {
      outcome: 'saved' as const,
      draft: { ...personDraft, requestId, nextStep: index < rightCount ? ('person' as const) : ('ask' as const) },
    },
  }))
  const everyItem = cases.map(({ requestId }) => ({ ...items[0]!, id: requestId }))
  const score = { ...scoreAgent(cases, results, { ...material, items: everyItem }), brokenRules: [] }
  expect(reasonsAgentGateFails(score)).toHaveLength(reasonCount)
})

test('no cases never pass the gate', () => {
  expect(reasonsAgentGateFails(scoreAgent([], [], material))).toEqual(['there was nothing to score'])
})
