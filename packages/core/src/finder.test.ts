import { expect, test } from 'vite-plus/test'
import { describeFinder, readFinderChoice } from './finder.ts'

test.each([
  ['prepared', { kind: 'prepared' }],
  ['rules', { kind: 'rules' }],
  ['claude-some-model', { kind: 'claude', model: 'claude-some-model' }],
])('the name %s chooses a finder', (name, choice) => {
  expect(readFinderChoice(name)).toEqual(choice)
})

test.each(['prepard', '', 'Claude'])('a typing mistake such as "%s" never starts a paid finder', (name) => {
  expect(readFinderChoice(name)).toEqual({ kind: 'unknown', name })
})

test('names every finder, and only calls Claude an AI', () => {
  expect(describeFinder({ kind: 'rules' }).name).toBe('Word rules')
  expect(describeFinder({ kind: 'claude', model: 'claude-some-model' }).name).toBe('Claude (claude-some-model)')
  expect(describeFinder({ kind: 'prepared' })).toEqual({
    name: 'Prepared answers',
    note: 'Invented example. The questions are a fixed list.',
  })
})
