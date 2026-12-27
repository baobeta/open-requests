import { expect, test } from 'vitest'
import { endWithFullStop } from './wording.ts'

test.each(['It is final', 'It is final.', ' It is final. ', 'It is final\n'])('a sentence ends with one full stop: "%s"', (text) => {
  expect(endWithFullStop(text)).toBe('It is final.')
})

test.each(['Is it final?', 'Stop! '])('other signs at the end stay: "%s"', (text) => {
  expect(endWithFullStop(text)).toBe(text.trim())
})
