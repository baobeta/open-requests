import { expect, test } from 'vite-plus/test'
import { isSameSecret } from './hashes.ts'

test('two secrets are the same only when they are equal and not empty', () => {
  expect(isSameSecret('some-state', 'some-state')).toBe(true)
  expect(isSameSecret('some-state', 'some-statf')).toBe(false)
  expect(isSameSecret('some-state', 'some')).toBe(false)
  expect(isSameSecret('', '')).toBe(false)
})
