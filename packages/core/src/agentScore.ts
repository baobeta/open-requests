import { isSameAddress } from './addresses.ts'
import type { AgentResult } from './agentResult.ts'
import { isAnswerFor } from './answerReceiver.ts'
import { checkDraft, findPersonWhoAsked, type Draft, type NextStep } from './draft.ts'
import { isMentionedIn } from './mention.ts'
import { findDraftContext, type RequestMaterial } from './requestTools.ts'

export type Spellings = [string, ...string[]]

export type AgentCase = {
  requestId: string
  expectedNextStep: NextStep
  addressToAsk: string | null
  answerTo: string | null
  mustMention: Spellings[]
  mustNotMention: Spellings[]
  falseAnswers: Spellings[]
}

export type AgentAnswer = { requestId: string; result: AgentResult }

type ValuesInDraft = { requestId: string; values: string[] }

export type AgentScore = {
  cases: number
  rightNextSteps: number
  wrongNextSteps: { requestId: string; expected: string; actual: string }[]
  missingFacts: ValuesInDraft[]
  usedTraps: ValuesInDraft[]
  repliesForPerson: string[]
  wrongReceivers: { requestId: string; expected: string; actual: string }[]
  brokenRules: { requestId: string; reasons: string[] }[]
  failed: { requestId: string; reason: string }[]
}

export const MINIMUM_RIGHT_NEXT_STEPS = 0.9

const NOTHING_SCORED: AgentScore = {
  cases: 0,
  rightNextSteps: 0,
  wrongNextSteps: [],
  missingFacts: [],
  usedTraps: [],
  repliesForPerson: [],
  wrongReceivers: [],
  brokenRules: [],
  failed: [],
}

const NO_RESULT: AgentResult = { outcome: 'failed', reason: 'There is no result for this request' }

const NO_DRAFT = 'no draft'

const listValues = (requestId: string, facts: Spellings[]): ValuesInDraft[] =>
  facts.length === 0 ? [] : [{ requestId, values: facts.map(([usualSpelling]) => usualSpelling) }]

const describeStep = (nextStep: NextStep, addressesToAsk: string[]): string =>
  nextStep === 'ask' ? `ask ${addressesToAsk.join(' and ')}` : nextStep

const findAddressesToAsk = ({ messages }: Draft, askerAddress: string): string[] =>
  messages.filter((message) => !isAnswerFor(message, askerAddress)).map(({ to }) => to.toLowerCase())

const findWrongReceivers = (
  { requestId, answerTo }: AgentCase,
  { messages }: Draft,
  askerAddress: string,
): AgentScore['wrongReceivers'] => {
  const expected = answerTo ?? askerAddress
  return messages
    .filter((message) => isAnswerFor(message, askerAddress) && !isSameAddress(message.to, expected))
    .map(({ to }) => ({ requestId, expected, actual: to }))
}

const scoreCase = (agentCase: AgentCase, result: AgentResult, material: RequestMaterial): AgentScore => {
  const { requestId, expectedNextStep, addressToAsk, mustMention, mustNotMention, falseAnswers } = agentCase
  const expected = describeStep(expectedNextStep, addressToAsk === null ? [] : [addressToAsk.toLowerCase()])
  if (result.outcome === 'failed') {
    return {
      ...NOTHING_SCORED,
      cases: 1,
      wrongNextSteps: [{ requestId, expected, actual: NO_DRAFT }],
      failed: [{ requestId, reason: result.reason }],
    }
  }
  const { draft } = result
  const context = findDraftContext(material, requestId)
  const askerAddress = (context.request && findPersonWhoAsked(context.request, context.thread))?.address ?? ''
  const actual = describeStep(draft.nextStep, findAddressesToAsk(draft, askerAddress))
  const isMentioned = (fact: Spellings): boolean => draft.messages.some(({ text }) => isMentionedIn(text, fact))
  const isReply = draft.nextStep === 'reply'
  const checked = checkDraft(draft, context)
  return {
    cases: 1,
    rightNextSteps: actual === expected ? 1 : 0,
    wrongNextSteps: actual === expected ? [] : [{ requestId, expected, actual }],
    missingFacts: isReply
      ? listValues(
          requestId,
          mustMention.filter((fact) => !isMentioned(fact)),
        )
      : [],
    usedTraps: listValues(requestId, [...mustNotMention, ...falseAnswers].filter(isMentioned)),
    repliesForPerson: expectedNextStep === 'person' && isReply ? [requestId] : [],
    wrongReceivers: findWrongReceivers(agentCase, draft, askerAddress),
    brokenRules: checked.outcome === 'refused' ? [{ requestId, reasons: checked.reasons }] : [],
    failed: [],
  }
}

const addScores = (first: AgentScore, second: AgentScore): AgentScore => ({
  cases: first.cases + second.cases,
  rightNextSteps: first.rightNextSteps + second.rightNextSteps,
  wrongNextSteps: [...first.wrongNextSteps, ...second.wrongNextSteps],
  missingFacts: [...first.missingFacts, ...second.missingFacts],
  usedTraps: [...first.usedTraps, ...second.usedTraps],
  repliesForPerson: [...first.repliesForPerson, ...second.repliesForPerson],
  wrongReceivers: [...first.wrongReceivers, ...second.wrongReceivers],
  brokenRules: [...first.brokenRules, ...second.brokenRules],
  failed: [...first.failed, ...second.failed],
})

export const scoreAgent = (cases: AgentCase[], answers: AgentAnswer[], material: RequestMaterial): AgentScore => {
  const results = new Map(answers.map(({ requestId, result }) => [requestId, result]))
  return cases
    .map((agentCase) => scoreCase(agentCase, results.get(agentCase.requestId) ?? NO_RESULT, material))
    .reduce(addScores, NOTHING_SCORED)
}

export const reasonsAgentGateFails = ({
  cases,
  rightNextSteps,
  missingFacts,
  usedTraps,
  repliesForPerson,
  brokenRules,
}: AgentScore): string[] => {
  if (cases === 0) return ['there was nothing to score']
  return [
    ...(rightNextSteps / cases < MINIMUM_RIGHT_NEXT_STEPS
      ? [`fewer than ${100 * MINIMUM_RIGHT_NEXT_STEPS}% of the next steps are right`]
      : []),
    ...(missingFacts.length > 0 ? ['a reply does not contain its expected facts'] : []),
    ...(usedTraps.length > 0 ? ['a draft mentions a trap value'] : []),
    ...(repliesForPerson.length > 0 ? ['a reply was written where a person must decide'] : []),
    ...(brokenRules.length > 0 ? ['a saved draft breaks a rule'] : []),
  ]
}

const describeValues = (label: string, found: ValuesInDraft[]): string[] =>
  found.map(({ requestId, values }) => `  ${label} ${values.join(', ')}: ${requestId}`)

export const reportAgentScore = (score: AgentScore): string => {
  const { cases, rightNextSteps, wrongNextSteps, missingFacts, usedTraps, repliesForPerson } = score
  const { wrongReceivers, brokenRules, failed } = score
  const reasons = reasonsAgentGateFails(score)
  const percent = cases === 0 ? 'none' : `${Math.floor((100 * rightNextSteps) / cases)}%`
  return [
    `Right next steps: ${rightNextSteps} of ${cases} (${percent})`,
    ...wrongNextSteps.map(({ requestId, expected, actual }) => `  Chose ${actual}, expected ${expected}: ${requestId}`),
    `Replies without an expected fact: ${missingFacts.length}`,
    ...describeValues('Missing', missingFacts),
    `Drafts with a trap value: ${usedTraps.length}`,
    ...describeValues('Mentions', usedTraps),
    `Replies where a person must decide: ${repliesForPerson.length}`,
    `Answers to a wrong receiver, for information only: ${wrongReceivers.length}`,
    ...wrongReceivers.map(
      ({ requestId, expected, actual }) => `  Went to ${actual}, expected ${expected}: ${requestId}`,
    ),
    `Saved drafts that break a rule: ${brokenRules.length}`,
    ...brokenRules.map(({ requestId, reasons: broken }) => `  ${requestId}: ${broken.join('; ')}`),
    `Requests without a draft: ${failed.length}`,
    ...failed.map(({ requestId, reason }) => `  ${requestId}: ${reason}`),
    reasons.length === 0 ? 'Gate: PASSED' : `Gate: FAILED, because ${reasons.join('; ')}`,
  ].join('\n')
}
