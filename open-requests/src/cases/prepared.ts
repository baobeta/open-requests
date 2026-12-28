import type { FinderAnswer } from '@open-requests/core/questions'
import { practiceCases } from './practice.ts'

const plannedProblems: Record<string, FinderAnswer> = {
  p10: {
    outcome: 'checked',
    found: [{ emailId: 'p10-1', quote: 'Does your cost estimate cover the transformer?', status: 'open' }],
  },
  p14: {
    outcome: 'checked',
    found: [{ emailId: 'p14-1', quote: 'do we need a building permit for the containers?', status: 'unclear' }],
  },
  p18: { outcome: 'failed', reason: 'This is a planned example of a thread that fails' },
}

export const prepareAnswer = (threadId: string): FinderAnswer => {
  const plannedProblem = plannedProblems[threadId]
  if (plannedProblem) return plannedProblem
  const practiceCase = practiceCases.find(({ id }) => id === threadId)
  return practiceCase
    ? { outcome: 'checked', found: practiceCase.expected }
    : { outcome: 'failed', reason: 'There is no prepared answer for this email' }
}
