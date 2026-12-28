import { expect, test } from 'vite-plus/test'
import { changeMark, describeMark, isSameMark, readMarks, readPersonName, writeMarks, type Marks } from './marks.ts'

const marks: Marks = {
  first: { kind: 'answered' },
  second: { kind: 'waiting', on: 'Tom Falk' },
  third: { kind: 'not-a-question' },
  fourth: { kind: 'no-reply-needed' },
}

test('saved marks come back unchanged', () => {
  expect(readMarks(writeMarks(marks))).toEqual(marks)
})

test.each([null, '', '{', 'null', '[]', '7', '"text"'])('starts without marks when the saved text is %s', (text) => {
  expect(readMarks(text)).toEqual({})
})

test('drops only the broken marks', () => {
  const text = JSON.stringify({
    ...marks,
    unknownKind: { kind: 'deleted' },
    nobody: { kind: 'waiting', on: ' ' },
    noName: { kind: 'waiting' },
    empty: null,
  })
  expect(readMarks(text)).toEqual(marks)
})

test('adds, replaces and removes a mark without changing the old marks', () => {
  const before = structuredClone(marks)
  expect(changeMark(marks, 'fifth', { kind: 'answered' })).toEqual({ ...marks, fifth: { kind: 'answered' } })
  expect(changeMark(marks, 'first', { kind: 'not-a-question' }).first).toEqual({ kind: 'not-a-question' })
  expect(changeMark(marks, 'first', null)).toEqual({ second: marks.second, third: marks.third, fourth: marks.fourth })
  expect(marks).toEqual(before)
})

test('says what each mark means', () => {
  expect(Object.values(marks).map(describeMark)).toEqual([
    'Answered',
    'Waiting on Tom Falk',
    'Not a question',
    'No reply needed',
  ])
})

test.each([
  ['  Tom   Falk ', 'Tom Falk'],
  ['   ', null],
  ['x'.repeat(200), 'x'.repeat(80)],
])('reads the name of a person from "%s"', (text, name) => {
  expect(readPersonName(text)).toBe(name)
})

test('two marks are the same only with the same kind and the same person', () => {
  expect(isSameMark({ kind: 'waiting', on: 'Tom Falk' }, { kind: 'waiting', on: 'Tom Falk' })).toBe(true)
  expect(isSameMark(null, null)).toBe(true)
  expect(isSameMark({ kind: 'waiting', on: 'Tom Falk' }, { kind: 'waiting', on: 'Lea Winter' })).toBe(false)
  expect(isSameMark({ kind: 'answered' }, { kind: 'not-a-question' })).toBe(false)
  expect(isSameMark({ kind: 'answered' }, null)).toBe(false)
})
