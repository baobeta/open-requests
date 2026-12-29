import { readFile } from 'node:fs/promises'
import {
  findPathOfSecret,
  SECRETS,
  type Environment,
  type SecretFile,
  type SecretFiles,
  type SecretName,
} from '@open-requests/core/secretFiles'
import { nameCause } from './errorCause.ts'

const readSecretFile = async (path: string): Promise<SecretFile> => {
  try {
    return { outcome: 'read', text: await readFile(path, 'utf8') }
  } catch (error) {
    return { outcome: 'failed', reason: nameCause(error) }
  }
}

export const readSecretFiles = async (
  environment: Environment,
  secrets: readonly SecretName[] = SECRETS,
): Promise<SecretFiles> => {
  const files = secrets.map(async (secret): Promise<SecretFiles> => {
    const path = findPathOfSecret(environment, secret)
    return path === null ? {} : { [secret]: await readSecretFile(path) }
  })
  return Object.assign({}, ...(await Promise.all(files)))
}
