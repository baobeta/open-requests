import type { Draft } from './draft.ts'
import type { ListItem } from './list.ts'

export type AgentResult = { outcome: 'saved'; draft: Draft } | { outcome: 'failed'; reason: string }

export type AgentRun = { request: ListItem; result: AgentResult }

export const describeRunWithoutDraft = (stopReason: string | null): string => {
  switch (stopReason) {
    case null:
    case 'end_turn':
    case 'stop_sequence':
      return 'The agent finished without saving a draft'
    case 'tool_use':
      return 'The agent used all its steps without saving a draft'
    case 'max_tokens':
      return 'A reply of the agent was too long and was cut off'
    case 'refusal':
      return 'Claude declined to work on this request'
    default:
      return `Claude stopped early: ${stopReason}`
  }
}

const describeResult = (result: AgentResult): string[] => {
  if (result.outcome === 'failed') return [`no draft: ${result.reason}`]
  const { nextStep, messages, reason } = result.draft
  const receivers = messages
    .map(({ to, copyTo }) => (copyTo === null ? to : `${to} with a copy to ${copyTo}`))
    .join(' and ')
  return [receivers === '' ? nextStep : `${nextStep}, for ${receivers}`, reason]
}

export const reportAgentRun = ({ request, result }: AgentRun): string =>
  [
    `${request.project}, ${request.daysWaiting} days, ${request.askedBy}: "${request.quote}"`,
    ...describeResult(result).map((line) => `  ${line}`),
  ].join('\n')
