import { expect, test } from 'vite-plus/test'
import { nameShortcut, readShortcut, type PressedKeys } from './shortcuts.ts'

const enter: PressedKeys = {
  key: 'Enter',
  hasCommandKey: true,
  hasOtherKeys: false,
  isRepeated: false,
  isInTextField: false,
  isInMenuOrWarning: false,
}
const undo: PressedKeys = { ...enter, key: 'z' }

test('Ctrl or Cmd with Enter presses the main button, also from the search field', () => {
  expect(readShortcut(enter)).toBe('main-action')
  expect(readShortcut({ ...enter, isInTextField: true })).toBe('main-action')
})

test('Ctrl or Cmd with Z takes back the last change, also with caps lock', () => {
  expect(readShortcut(undo)).toBe('undo')
  expect(readShortcut({ ...undo, key: 'Z' })).toBe('undo')
})

test('Ctrl or Cmd with Z in a text field stays with the text', () => {
  expect(readShortcut({ ...undo, isInTextField: true })).toBeNull()
})

test.each([
  ['a key without Ctrl or Cmd', { hasCommandKey: false }],
  ['a key that is held down', { isRepeated: true }],
  ['a key with Shift or Alt', { hasOtherKeys: true }],
  ['a key inside a menu or a warning', { isInMenuOrWarning: true }],
  ['another key', { key: 'a' }],
])('%s does nothing', (_name, change) => {
  expect(readShortcut({ ...enter, ...change })).toBeNull()
  expect(readShortcut({ ...undo, ...change })).toBeNull()
})

test('the shortcuts have the names of the keyboard in front of the person', () => {
  expect(nameShortcut('main-action', true)).toEqual({ shown: 'Cmd+Enter', forScreenReaders: 'Meta+Enter' })
  expect(nameShortcut('main-action', false)).toEqual({ shown: 'Ctrl+Enter', forScreenReaders: 'Control+Enter' })
  expect(nameShortcut('undo', true)).toEqual({ shown: 'Cmd+Z', forScreenReaders: 'Meta+Z' })
})
