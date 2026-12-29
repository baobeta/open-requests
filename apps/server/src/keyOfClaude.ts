import { fillInSecrets, type Environment, type SecretFiles } from '@open-requests/core/secretFiles'

export const giveKeyToLibraryOfClaude = (environment: Environment, files: SecretFiles): void => {
  Object.assign(environment, fillInSecrets(environment, files, ['ANTHROPIC_API_KEY']).environment)
}
