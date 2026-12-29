import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NAME_OF_DATABASE, USER_OF_THE_PROGRAMS, USER_WHO_MAY_DO_EVERYTHING } from '@open-requests/core/trial'
import type { Finished } from './runProgram.ts'
import { composeTrial, FOLDER_OF_SECRETS } from './trialParts.ts'

const ASK_WITH_PASSWORD = 'IFS= read -r PGPASSWORD; export PGPASSWORD; exec psql "$1" -XAt -c "$2"'
const LIST_USERS_FROM_OUTSIDE = 'SELECT DISTINCT usename FROM pg_stat_activity WHERE client_addr IS NOT NULL'

export const askAsProgram = async (statement: string, encryption: 'require' | 'disable'): Promise<Finished> => {
  const connection = `host=database dbname=${NAME_OF_DATABASE} user=${USER_OF_THE_PROGRAMS} sslmode=${encryption}`
  const command = ['sh', '-c', ASK_WITH_PASSWORD, 'sh', connection, statement]
  const password = await readFile(join(FOLDER_OF_SECRETS, 'program-password'), 'utf8')
  return composeTrial(['exec', '--no-TTY', 'database', ...command], { input: `${password}\n` })
}

export const readUsersOfDatabase = async (): Promise<string> => {
  const command = ['psql', '-XAt', '-U', USER_WHO_MAY_DO_EVERYTHING, '-c', LIST_USERS_FROM_OUTSIDE]
  return (await composeTrial(['exec', '--no-TTY', 'database', ...command])).output
}
