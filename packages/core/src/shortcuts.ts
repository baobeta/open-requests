export type Shortcut = 'main-action' | 'undo'

export type PressedKeys = {
  key: string
  hasCommandKey: boolean
  hasOtherKeys: boolean
  isRepeated: boolean
  isInTextField: boolean
  isInMenuOrWarning: boolean
}

export type ShortcutName = { shown: string; forScreenReaders: string }

const KEYS: Record<Shortcut, string> = { 'main-action': 'Enter', undo: 'Z' }

export const readShortcut = (pressed: PressedKeys): Shortcut | null => {
  const isShortcut = pressed.hasCommandKey && !pressed.hasOtherKeys && !pressed.isRepeated && !pressed.isInMenuOrWarning
  if (!isShortcut) return null
  if (pressed.key === KEYS['main-action']) return 'main-action'
  return pressed.key.toUpperCase() === KEYS.undo && !pressed.isInTextField ? 'undo' : null
}

export const nameShortcut = (shortcut: Shortcut, isAppleKeyboard: boolean): ShortcutName => {
  const [shown, forScreenReaders] = isAppleKeyboard ? ['Cmd', 'Meta'] : ['Ctrl', 'Control']
  return { shown: `${shown}+${KEYS[shortcut]}`, forScreenReaders: `${forScreenReaders}+${KEYS[shortcut]}` }
}
