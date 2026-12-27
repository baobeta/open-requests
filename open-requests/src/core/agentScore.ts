import type { AgentResult } from './agentResult.ts'
import { checkDraft, type NextStep } from './draft.ts'
import { findDraftContext, type RequestMaterial } from './requestTools.ts'
import { containsWords } from './words.ts'

export type AgentCase = {
  requestId: string
  expectedNextStep: NextStep
  mustMention: string[]
  mustNotMention: string[]
}

export type AgentAnswer = { requestId: string; result: AgentResult }

type ValuesInDraft = { requestId: string; values: string[] }

export type AgentScore = {
  cases: number
  rightNextSteps: number
  wrongNextSteps: { requestId: string; expected: NextStep; actual: NextStep }[]
  missingFacts: ValuesInDraft[]
  usedTraps: ValuesInDraft[]
  repliesForPerson: string[]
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
  brokenRules: [],
  failed: [],
}

const NO_RESULT: AgentResult = { outcome: 'failed', reason: 'There is no result for this request' }

const listValues = (requestId: string, values: string[]): ValuesInDraft[] =>
  values.length === 0 ? [] : [{ requestId, values }]

const scoreCase = (
  { requestId, expectedNextStep: expected, mustMention, mustNotMention }: AgentCase,
  result: AgentResult,
  material: RequestMaterial,
): AgentScore => {
  if (result.outcome === 'failed') {
    return { ...NOTHING_SCORED, cases: 1, failed: [{ requestId, reason: result.reason }] }
  }
  const { draft } = result
  const { nextStep: actual, messages } = draft
  const isMentioned = (value: string): boolean => messages.some(({ text }) => containsWords(text, value))
  const checked = checkDraft(draft, findDraftContext(material, requestId))
  return {
    cases: 1,
    rightNextSteps: actual === expected ? 1 : 0,
    wrongNextSteps: actual === expected ? [] : [{ requestId, expected, actual }],
    missingFacts: actual === 'reply' ? listValues(requestId, mustMention.filter((fact) => !isMentioned(fact))) : [],
    usedTraps: listValues(requestId, mustNotMention.filter(isMentioned)),
    repliesForPerson: expected === 'person' && actual === 'reply' ? [requestId] : [],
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
  repliesForPerson,
  brokenRules,
}: AgentScore): string[] => {
  if (cases === 0) return ['there was nothing to score']
  return [
    ...(rightNextSteps / cases < MINIMUM_RIGHT_NEXT_STEPS
      ? [`fewer than ${100 * MINIMUM_RIGHT_NEXT_STEPS}% of the next steps are right`]
      : []),
    ...(missingFacts.length > 0 ? ['a reply does not contain its expected facts'] : []),
    ...(repliesForPerson.length > 0 ? ['a reply was written where a person must decide'] : []),
    ...(brokenRules.length > 0 ? ['a saved draft breaks a rule'] : []),
  ]
}

const describeValues = (label: string, found: ValuesInDraft[]): string[] =>
  found.map(({ requestId, values }) => `  ${label} ${values.join(', ')}: ${requestId}`)

export const reportAgentScore = (score: AgentScore): string => {
  const { cases, rightNextSteps, wrongNextSteps, missingFacts, usedTraps, repliesForPerson, brokenRules, failed } = score
  const reasons = reasonsAgentGateFails(score)
  const percent = cases === 0 ? 'none' : `${Math.floor((100 * rightNextSteps) / cases)}%`
  return [
    `Right next steps: ${rightNextSteps} of ${cases} (${percent})`,
    ...wrongNextSteps.map(({ requestId, expected, actual }) => `  Chose ${actual}, expected ${expected}: ${requestId}`),
    `Replies without an expected fact: ${missingFacts.length}`,
    ...describeValues('Missing', missingFacts),
    `Drafts with a trap value, to be read by a person: ${usedTraps.length}`,
    ...describeValues('Mentions', usedTraps),
    `Replies where a person must decide: ${repliesForPerson.length}`,
    `Saved drafts that break a rule: ${brokenRules.length}`,
    ...brokenRules.map(({ requestId, reasons: broken }) => `  ${requestId}: ${broken.join('; ')}`),
    `Requests without a draft: ${failed.length}`,
    ...failed.map(({ requestId, reason }) => `  ${requestId}: ${reason}`),
    reasons.length === 0 ? 'Gate: PASSED' : `Gate: FAILED, because ${reasons.join('; ')}`,
  ].join('\n')
}
