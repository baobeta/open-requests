import { expect, test } from 'vitest'
import { build, type Rolldown } from 'vite'

const LONGEST_BUILD = 30_000

const buildInMemory = async (): Promise<Rolldown.RolldownOutput> => {
  const result = await build({ configFile: 'vite.config.ts', logLevel: 'silent', build: { write: false } })
  if ('output' in result) return result
  throw new Error('The page was not built once')
}

test(
  'the page is one script, so an open page still works after a new build',
  async () => {
    const { output } = await buildInMemory()
    const scripts = output.filter(({ type }) => type === 'chunk').map(({ name }) => name)
    expect(scripts).toEqual(['index'])
  },
  LONGEST_BUILD,
)
