import { expect, test } from 'vite-plus/test'
import theme from '../theme.css?raw'
import { NARROWEST_SCREEN } from './useScreenSize.ts'

test('the styles change the layout at the same screen size as the page', () => {
  expect(theme).toContain(`--breakpoint-md: ${NARROWEST_SCREEN.listAndQuestion};`)
})
