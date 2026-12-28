import { useBreakpoints } from '@vueuse/core'

export const NARROWEST_SCREEN = { listAndQuestion: '48rem', rail: '73.75rem' }

export const useScreenSize = () => {
  const screen = useBreakpoints(NARROWEST_SCREEN)
  return { isWide: screen.listAndQuestion, hasRail: screen.rail }
}
