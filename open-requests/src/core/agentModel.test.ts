import { expect, test } from 'vite-plus/test'
import { DEFAULT_AGENT_MODEL, describeModelProblem } from './agentModel.ts'

test('the default model can be used', () => {
  expect(describeModelProblem(DEFAULT_AGENT_MODEL)).toBeNull()
})

test.each(['prepared', 'rules', 'haiku', ''])('"%s" is not a model that can work as the agent', (name) => {
  expect(describeModelProblem(name)).toContain(DEFAULT_AGENT_MODEL)
})
