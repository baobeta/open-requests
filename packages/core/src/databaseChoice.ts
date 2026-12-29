import type { Failure } from './commandResult.ts'

export type DatabaseChoice =
  | { outcome: 'chosen'; kind: 'data-folder' }
  | { outcome: 'chosen'; kind: 'other-folder' | 'postgres'; address: string }

const POSTGRES_ADDRESS = /^postgres(?:ql)?:\/\//
const FOLDER_ADDRESS = /^file:\/\//
const SERVER_AND_SETTINGS = /^\w+:\/\/([^/?#]*)[^?#]*(?:\?([^#]*))?/
const THIS_COMPUTER = /^(?:localhost|127(?:\.(?:25[0-5]|2[0-4]\d|1?\d{1,2})){3}|\[::1\])(?::\d+)?$/i
const CHECKED_ENCRYPTION = 'sslmode=verify-full'
const PLAIN_SETTING = /^[a-z_]+(?:=|$)/
const SETTING_THAT_WEAKENS = /^(?:host|ssl|sslmode|uselibpqcompat)(?:=|$)/

const failed = (reason: string): Failure => ({ outcome: 'failed', reason })

const WEAKENING_SETTING = failed(
  `DATABASE_URL must not contain spaces, the settings host, ssl or uselibpqcompat, or any sslmode except ${CHECKED_ENCRYPTION}`,
)

const UNPROTECTED_SERVER = failed(
  `DATABASE_URL must contain ${CHECKED_ENCRYPTION}, because the server is not on this computer. Without it, somebody on the way could read the password and the emails`,
)

const isAllowedSetting = (setting: string): boolean =>
  setting === CHECKED_ENCRYPTION || (PLAIN_SETTING.test(setting) && !SETTING_THAT_WEAKENS.test(setting))

const chooseServer = (address: string): DatabaseChoice | Failure => {
  const [, server = '', query = ''] = SERVER_AND_SETTINGS.exec(address) ?? []
  const settings = query.split('&').filter((setting) => setting !== '')
  if (/\s/.test(address) || !settings.every(isAllowedSetting)) return WEAKENING_SETTING
  const isOnThisComputer = THIS_COMPUTER.test(server.slice(server.lastIndexOf('@') + 1))
  return isOnThisComputer || settings.includes(CHECKED_ENCRYPTION)
    ? { outcome: 'chosen', kind: 'postgres', address }
    : UNPROTECTED_SERVER
}

export const chooseDatabase = (environment: Record<string, string | undefined>): DatabaseChoice | Failure => {
  const address = environment.DATABASE_URL?.trim() ?? ''
  if (address === '') return { outcome: 'chosen', kind: 'data-folder' }
  if (POSTGRES_ADDRESS.test(address)) return chooseServer(address)
  if (FOLDER_ADDRESS.test(address)) return { outcome: 'chosen', kind: 'other-folder', address }
  return failed(
    'DATABASE_URL must start with postgres:// for a server or file:// for a folder. Without it the database is in data/database',
  )
}

export const CONTAINER_NEEDS_SERVER = failed(
  'This program runs in a container and needs a Postgres server in DATABASE_URL or DATABASE_URL_FILE. A database in a folder would be lost together with the container',
)

export const expectServer = (choice: DatabaseChoice | Failure, refusal: Failure): DatabaseChoice | Failure =>
  choice.outcome === 'chosen' && choice.kind !== 'postgres' ? refusal : choice
