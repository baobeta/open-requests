import { useSyncExternalStore } from 'react'

const wideScreen = window.matchMedia('(min-width: 45rem)')

const subscribe = (onChange: () => void) => {
  wideScreen.addEventListener('change', onChange)
  return () => wideScreen.removeEventListener('change', onChange)
}

export const useWideScreen = (): boolean => useSyncExternalStore(subscribe, () => wideScreen.matches)
