import { expect, test } from 'vite-plus/test'
import { matchesSearch } from './questionSearch.ts'

const texts = ['Zoë Müller', 'How high is\nthe fence?', 'Solar A: fence']

test.each(['', '  ', 'fence', 'FENCE', 'zoe', 'muller', 'Müller', 'fence zoe', 'fen', 'is the', ' high   fence '])(
  'finds the question with “%s”',
  (search) => {
    expect(matchesSearch(search, texts)).toBe(true)
  },
)

test.each(['crane', 'fence crane', 'zoex', '.*'])('does not find it with “%s”', (search) => {
  expect(matchesSearch(search, texts)).toBe(false)
})
