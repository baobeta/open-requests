import { expect, test } from 'vite-plus/test'
import { containsWords, wordsIn } from './words.ts'

test('finds whole words and ignores capitals, signs and line breaks', () => {
  expect(wordsIn('> When is\nthe *visit*?')).toEqual(['when', 'is', 'the', 'visit'])
  expect(wordsIn('👍 ...')).toEqual([])
  expect(containsWords('Solar array visit', 'Solar A')).toBe(false)
})

test('accented letters are the same however the mail program stores them', () => {
  expect(containsWords('le coût du raccordement'.normalize('NFD'), 'coût'.normalize('NFC'))).toBe(true)
})

test('finds words in languages without spaces', () => {
  expect(containsWords('并网费用是五千欧元。', '五千欧元')).toBe(true)
  expect(wordsIn('EPC合同')).toEqual(['epc', '合', '同'])
})
