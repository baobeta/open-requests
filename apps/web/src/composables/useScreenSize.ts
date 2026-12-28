import { useBreakpoints } from '@vueuse/core'

export const NARROWEST_SCREEN = { listAndQuestion: '48rem' }

export const useScreenSize = () => {
  const screen = useBreakpoints(NARROWEST_SCREEN)
  return { isWide: screen.listAndQuestion }
}
