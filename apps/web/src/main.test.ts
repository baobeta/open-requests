import { afterEach, expect, test, vi } from 'vite-plus/test'
import { config } from 'zod'

const LONGEST_TEST_IN_MILLISECONDS = 30_000

afterEach(() => {
  vi.unstubAllGlobals()
})

test(
  'the page starts without code made from text, which the security policy forbids',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }))
    const place = document.createElement('div')
    place.id = 'page'
    document.body.append(place)
    await import('./main.ts')
    expect(config().jitless).toBe(true)
    await vi.waitFor(() => expect(place.textContent).toContain('The list did not load'))
  },
)
