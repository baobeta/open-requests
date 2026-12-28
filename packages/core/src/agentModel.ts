import { readFinderChoice } from './finder.ts'

export const DEFAULT_AGENT_MODEL = 'claude-haiku-5-5'

export const describeModelProblem = (model: string): string | null =>
  readFinderChoice(model).kind === 'claude'
    ? null
    : `Unknown model: ${model}. Use the name of a Claude model, such as ${DEFAULT_AGENT_MODEL}`
