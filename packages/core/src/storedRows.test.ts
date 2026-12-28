import { expect, test } from 'vite-plus/test'
import { z } from 'zod'
import { readRows, storedTimeSchema } from './storedRows.ts'

const schema = z.object({ name: z.string(), savedAt: storedTimeSchema })

test('reads every row, with times as text', () => {
  expect(readRows('draft', schema, [{ name: 'a', savedAt: new Date('2026-11-12T09:00:00Z') }])).toEqual({
    outcome: 'read',
    rows: [{ name: 'a', savedAt: '2026-11-12T09:00:00.000Z' }],
  })
})

test('counts the rows that cannot be read, and shows nothing of them', () => {
  expect(readRows('draft', schema, [{ name: 7 }, null, { name: 'a', savedAt: new Date(0) }])).toEqual({
    outcome: 'failed',
    reason: 'The table draft has 2 entries that cannot be read',
  })
})
