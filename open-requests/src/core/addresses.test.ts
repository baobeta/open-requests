import { expect, test } from 'vite-plus/test'
import { containsEmailAddress, findUnknownAddresses, withoutAddresses } from './addresses.ts'

test.each([
  ['Write to Anna@Client-A.example.', 'anna@client-a.example'],
  ['See https://grid.example/apply.', 'grid.example/apply'],
  ['See www.grid.example', 'https://grid.example/'],
  ['[form](https://grid.example/apply)', 'https://grid.example/apply'],
  ['No address here. Costs are 6.8 MW, e.g. today', 'nothing'],
])('accepts "%s" when the material has "%s"', (message, material) => {
  expect(findUnknownAddresses(message, [material])).toEqual([])
})

test.each([
  ['anna@client-b.example', 'anna@client-a.example'],
  ['https://grid.example.evil.example', 'https://grid.example'],
  ['https://grid.example/login', 'https://grid.example'],
  ['grid.example', 'connections@grid.example'],
  ['https://anna@evil.example', 'anna@client-a.example'],
  ['evil.example/pay', 'nothing'],
  ['ftp://10.0.0.1/file', 'nothing'],
  ['eva@other\u200b.example', 'nothing'],
])('refuses "%s" when the material only has "%s"', (message, material) => {
  expect(findUnknownAddresses(message, [material])).toHaveLength(1)
})

test('shows each unknown address once', () => {
  expect(findUnknownAddresses('eva@other.example and eva@other.example', [])).toEqual(['eva@other.example'])
})

test('removes addresses, so that numbers in them do not count', () => {
  expect(withoutAddresses('See https://grid.example/2026/7 on page 3')).not.toMatch(/2026|7/)
  expect(withoutAddresses('See https://grid.example/2026/7 on page 3')).toContain('on page 3')
})

test('reads very long text without delay', () => {
  const longText = `${'a'.repeat(50_000)} ${'a.'.repeat(50_000)}`
  const start = performance.now()
  findUnknownAddresses(longText, [])
  expect(performance.now() - start).toBeLessThan(1000)
})

test.each([
  "Send it to 'eva@other.example'.",
  'Send it to _eva@other.example_.',
  'Send it to *Eva@Other.example*.',
  'Send it to "eva@other.example".',
])('finds an address between marks: %s', (text) => {
  expect(containsEmailAddress(text, 'eva@other.example')).toBe(true)
})

test.each([
  'Send it to sue.eva@other.example.',
  'Send it to sue-eva@other.example.',
  'Send it to _eva@other.example.',
  'Send it to eva@other.example.org.',
  'Send it to eva@other.example-group.example.',
])('does not take a part of a longer address for the address: %s', (text) => {
  expect(containsEmailAddress(text, 'eva@other.example')).toBe(false)
})
