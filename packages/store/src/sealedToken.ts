import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import type { Failure } from '@open-requests/core/commandResult'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import { TOKEN_NOT_OPENED } from '@open-requests/core/storeFailure'

export type TokenKeys = Pick<ServerSettings, 'tokenKey' | 'tokenKeyBefore'>

export type OpenedToken = { outcome: 'opened'; token: string; mustBeSealedAgain: boolean } | Failure

const VERSION = 'v1'
const CIPHER = 'aes-256-gcm'
const NONCE_LENGTH_IN_BYTES = 12
const PROOF_LENGTH_IN_BYTES = 16
const PROOF_SETTINGS = { authTagLength: PROOF_LENGTH_IN_BYTES }

const readKey = (key: string): Buffer => Buffer.from(key, 'base64')

export const sealToken = (token: string, personId: string, key: string): string => {
  const nonce = randomBytes(NONCE_LENGTH_IN_BYTES)
  const cipher = createCipheriv(CIPHER, readKey(key), nonce, PROOF_SETTINGS).setAAD(Buffer.from(personId))
  const content = Buffer.concat([cipher.update(token, 'utf8'), cipher.final(), cipher.getAuthTag()])
  return [VERSION, nonce.toString('base64url'), content.toString('base64url')].join('.')
}

const openWithKey = (sealed: string, personId: string, key: string): string | null => {
  const [version, nonce = '', content = ''] = sealed.split('.')
  if (version !== VERSION) return null
  const bytes = Buffer.from(content, 'base64url')
  try {
    const decipher = createDecipheriv(CIPHER, readKey(key), Buffer.from(nonce, 'base64url'), PROOF_SETTINGS)
      .setAAD(Buffer.from(personId))
      .setAuthTag(bytes.subarray(-PROOF_LENGTH_IN_BYTES))
    return Buffer.concat([decipher.update(bytes.subarray(0, -PROOF_LENGTH_IN_BYTES)), decipher.final()]).toString()
  } catch {
    return null
  }
}

export const openToken = (sealed: string, personId: string, { tokenKey, tokenKeyBefore }: TokenKeys): OpenedToken => {
  const token = openWithKey(sealed, personId, tokenKey)
  if (token !== null) return { outcome: 'opened', token, mustBeSealedAgain: false }
  const earlierToken = tokenKeyBefore === null ? null : openWithKey(sealed, personId, tokenKeyBefore)
  return earlierToken === null ? TOKEN_NOT_OPENED : { outcome: 'opened', token: earlierToken, mustBeSealedAgain: true }
}
