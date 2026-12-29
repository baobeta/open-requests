import type { Failure } from './commandResult.ts'

export type Environment = Record<string, string | undefined>

export const SECRETS = [
  'DATABASE_URL',
  'GOOGLE_CLIENT_SECRET',
  'TOKEN_KEY',
  'TOKEN_KEY_BEFORE',
  'ANTHROPIC_API_KEY',
] as const

export type SecretName = (typeof SECRETS)[number]

export type SecretFile = { outcome: 'read'; text: string } | Failure

export type SecretFiles = Partial<Record<SecretName, SecretFile>>

export type ProblemOfSecret = { secret: SecretName; text: string }

const FILE_NOT_OPENED: Failure = { outcome: 'failed', reason: 'not opened' }

const nameFileOf = (secret: SecretName): string => `${secret}_FILE`

const readSetting = (environment: Environment, name: string): string | null => environment[name]?.trim() || null

export const findPathOfSecret = (environment: Environment, secret: SecretName): string | null =>
  readSetting(environment, nameFileOf(secret))

const chooseSecret = (
  environment: Environment,
  secret: SecretName,
  file: SecretFile = FILE_NOT_OPENED,
): { value: string } | { problem: string } | null => {
  const nameOfFile = nameFileOf(secret)
  if (findPathOfSecret(environment, secret) === null) return null
  if (readSetting(environment, secret) !== null)
    return { problem: `Only one of ${secret} and ${nameOfFile} can be set` }
  if (file.outcome === 'failed') return { problem: `The file in ${nameOfFile} cannot be read (${file.reason})` }
  const value = file.text.trim()
  return value === '' ? { problem: `The file in ${nameOfFile} is empty` } : { value }
}

export const fillInSecrets = (
  environment: Environment,
  files: SecretFiles,
  secrets: readonly SecretName[] = SECRETS,
): { environment: Environment; problems: ProblemOfSecret[] } => {
  const chosen = secrets.map((secret) => ({ secret, choice: chooseSecret(environment, secret, files[secret]) }))
  return {
    environment: {
      ...environment,
      ...Object.fromEntries(
        chosen.flatMap(({ secret, choice }) => (choice && 'value' in choice ? [[secret, choice.value]] : [])),
      ),
    },
    problems: chosen.flatMap(({ secret, choice }) =>
      choice && 'problem' in choice ? [{ secret, text: choice.problem }] : [],
    ),
  }
}
