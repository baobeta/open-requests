import { expect, test } from 'vite-plus/test'
import {
  completeChange,
  decideMarkChange,
  describeMarkConflict,
  NEVER_MARKED,
  readMarkRows,
  writeMarkColumns,
  type MarkChange,
  type SavedMark,
} from './markChange.ts'

const EARLIER = '2026-11-12T09:00:00.000Z'
const LATER = '2026-11-12T09:05:00.000Z'

const wanted: MarkChange = { questionId: 'a', mark: { kind: 'answered' }, seenVersion: 0, changedAt: LATER }
const saved: SavedMark = { mark: { kind: 'waiting', on: 'Tom Falk' }, version: 2, changedAt: EARLIER }

test('the first mark of a question is saved with version 1', () => {
  expect(decideMarkChange(NEVER_MARKED, wanted)).toEqual({
    outcome: 'saved',
    saved: { mark: { kind: 'answered' }, version: 1, changedAt: LATER },
  })
})

test('a change by somebody who saw the latest mark is saved with the next version', () => {
  expect(decideMarkChange(saved, { ...wanted, seenVersion: 2 })).toEqual({
    outcome: 'saved',
    saved: { mark: { kind: 'answered' }, version: 3, changedAt: LATER },
  })
})

test.each([0, 1, 3])('somebody who saw version %i gets the saved mark back', (seenVersion) => {
  expect(decideMarkChange(saved, { ...wanted, seenVersion })).toEqual({ outcome: 'conflict', saved })
})

test('putting a question back to open follows the same rule', () => {
  expect(decideMarkChange(saved, { ...wanted, mark: null, seenVersion: 2 })).toEqual({
    outcome: 'saved',
    saved: { mark: null, version: 3, changedAt: LATER },
  })
  expect(decideMarkChange(saved, { ...wanted, mark: null, seenVersion: 1 })).toEqual({ outcome: 'conflict', saved })
})

test('a question that was put back and marked again is not the one that somebody saw before', () => {
  const putBack = decideMarkChange({ ...saved, version: 1 }, { ...wanted, mark: null, seenVersion: 1 })
  const markedAgain = decideMarkChange(putBack.saved, { ...wanted, seenVersion: putBack.saved.version })
  expect(decideMarkChange(markedAgain.saved, { ...wanted, mark: null, seenVersion: 1 }).outcome).toBe('conflict')
})

test.each([
  [{ kind: 'answered' } as const, 'Somebody else marked this as answered before you'],
  [{ kind: 'waiting', on: 'Tom Falk' } as const, 'Somebody else marked this as waiting on Tom Falk before you'],
  [{ kind: 'not-a-question' } as const, 'Somebody else marked this as not a question before you'],
  [{ kind: 'no-reply-needed' } as const, 'Somebody else marked this as no reply needed before you'],
  [null, 'Somebody else put this back on the open list before you'],
])('tells the second person what the first one did: %o', (mark, words) => {
  expect(describeMarkConflict({ ...saved, mark })).toBe(words)
})

test.each([null, { kind: 'answered' } as const, { kind: 'waiting', on: 'Tom Falk' } as const])(
  'a mark is read from the columns of the table as it was written: %o',
  (mark) => {
    const row = { questionId: 'a', ...writeMarkColumns(mark), version: 1, changedAt: new Date(EARLIER) }
    expect(readMarkRows([row])).toEqual({ outcome: 'read', marks: { a: { mark, version: 1, changedAt: EARLIER } } })
  },
)

test('a mark that could not be read again is refused before it is saved', () => {
  expect(completeChange({ ...wanted, mark: { kind: 'waiting', on: ' ' } })).toMatchObject({ outcome: 'failed' })
  expect(completeChange({ ...wanted, mark: null })).toEqual({ outcome: 'complete', change: { ...wanted, mark: null } })
  expect(completeChange({ ...wanted, mark: { kind: 'waiting', on: ' Tom Falk ' } })).toEqual({
    outcome: 'complete',
    change: { ...wanted, mark: { kind: 'waiting', on: 'Tom Falk' } },
  })
})

test('a broken row is a failure without the text of the question', () => {
  const broken = {
    questionId: 'a when is the visit?',
    kind: 'deleted',
    waitingOn: null,
    version: 1,
    changedAt: new Date(EARLIER),
  }
  expect(readMarkRows([broken])).toEqual({
    outcome: 'failed',
    reason: 'The table mark has 1 entry that cannot be read',
  })
})
