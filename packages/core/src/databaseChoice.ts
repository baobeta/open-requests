import type { Failure } from './commandResult.ts'

export type DatabaseChoice =
  | { outcome: 'chosen'; kind: 'data-folder' }
  | { outcome: 'chosen'; kind: 'other-folder' | 'postgres'; address: string }

const POSTGRES_ADDRESS = /^postgres(?:ql)?:\/\//
const FOLDER_ADDRESS = /^file:\/\//

export const chooseDatabase = (environment: Record<string, string | undefined>): DatabaseChoice | Failure => {
  const address = environment.DATABASE_URL?.trim() ?? ''
  if (address === '') return { outcome: 'chosen', kind: 'data-folder' }
  if (POSTGRES_ADDRESS.test(address)) return { outcome: 'chosen', kind: 'postgres', address }
  if (FOLDER_ADDRESS.test(address)) return { outcome: 'chosen', kind: 'other-folder', address }
  return {
    outcome: 'failed',
    reason:
      'DATABASE_URL must start with postgres:// for a server or file:// for a folder. Without it the database is in data/database',
  }
}
