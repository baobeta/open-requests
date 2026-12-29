import { expect, test } from 'vite-plus/test'
import { giveKeyToLibraryOfClaude } from './keyOfClaude.ts'

const PATH = '/run/secrets/key'

test('the library of Claude finds the key of a file where it looks for keys', () => {
  const environment = { ANTHROPIC_API_KEY_FILE: PATH, GMAIL_LABEL: 'Clients' }
  giveKeyToLibraryOfClaude(environment, { ANTHROPIC_API_KEY: { outcome: 'read', text: 'invented-credential\n' } })
  expect(environment).toEqual({
    ANTHROPIC_API_KEY_FILE: PATH,
    ANTHROPIC_API_KEY: 'invented-credential',
    GMAIL_LABEL: 'Clients',
  })
})

test('nothing changes without a file', () => {
  const environment = { GMAIL_LABEL: 'Clients', TOKEN_KEY_FILE: PATH }
  giveKeyToLibraryOfClaude(environment, { TOKEN_KEY: { outcome: 'read', text: 'invented-key' } })
  expect(environment).toEqual({ GMAIL_LABEL: 'Clients', TOKEN_KEY_FILE: PATH })
})
