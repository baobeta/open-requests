import { onKeyStroke } from '@vueuse/core'
import { nameShortcut, readShortcut, type Shortcut } from '@open-requests/core/shortcuts'

const TEXT_FIELDS = 'input, textarea, [contenteditable]'
const MENUS_AND_WARNINGS = '[role="menu"], [role="alertdialog"]'

const isInside = ({ target }: KeyboardEvent, selector: string): boolean =>
  target instanceof Element && target.closest(selector) !== null

const findShortcut = (event: KeyboardEvent): Shortcut | null =>
  readShortcut({
    key: event.key,
    hasCommandKey: event.metaKey || event.ctrlKey,
    hasOtherKeys: event.shiftKey || event.altKey,
    isRepeated: event.repeat,
    isInTextField: isInside(event, TEXT_FIELDS),
    isInMenuOrWarning: isInside(event, MENUS_AND_WARNINGS),
  })

const isAppleKeyboard = (): boolean => /Mac|iPhone|iPad/.test(navigator.userAgent)

export const nameShortcutHere = (shortcut: Shortcut) => nameShortcut(shortcut, isAppleKeyboard())

export const useShortcuts = (actions: Record<Shortcut, () => void>) =>
  onKeyStroke(
    (event) => findShortcut(event) !== null,
    (event) => {
      const shortcut = findShortcut(event)
      if (!shortcut) return
      event.preventDefault()
      actions[shortcut]()
    },
  )
