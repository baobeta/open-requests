import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { parseJson } from './json.ts'

export type GoogleClient = { clientId: string; clientSecret: string }

export type RedirectRequest = {
  method: string
  path: string
  code: string | null
  state: string | null
  error: string | null
}

export type RedirectAnswer = { outcome: 'code'; code: string } | { outcome: 'ignored' } | Failure

export type SavedToken = { outcome: 'read'; refreshToken: string } | Failure

type Environment = Record<string, string | undefined>

export const GMAIL_READ_ONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'
export const LONGEST_SIGN_IN_IN_MINUTES = 5
export const RETURN_TO_TERMINAL = 'You can close this tab. The terminal shows if the connection worked'

const CONNECT_COMMAND = 'vp run gmail-connect'
const CLIENT_SETTINGS = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] as const
const REDIRECT_PATH = '/'
const REFUSED_BY_PERSON = 'access_denied'
const GOOGLE_ERROR_NAME = /^[a-z_]{1,40}$/

export const CONNECT_AGAIN = `Run ${CONNECT_COMMAND} to sign in again`

const failed = (reason: string): Failure => ({ outcome: 'failed', reason })

export const readGoogleClient = (environment: Environment): { outcome: 'read'; client: GoogleClient } | Failure => {
  const [clientId = '', clientSecret = ''] = CLIENT_SETTINGS.map((name) => environment[name]?.trim())
  if (clientId && clientSecret) return { outcome: 'read', client: { clientId, clientSecret } }
  const missing = CLIENT_SETTINGS.filter((name) => !environment[name]?.trim())
  return failed(
    `${missing.join(' and ')} ${missing.length === 1 ? 'is' : 'are'} missing. Put the values of your Google client into the .env file, as the README explains`,
  )
}

export const askToSignIn = (address: string): string =>
  `Open this address in your browser and allow this tool to read your Gmail:\n\n${address}\n\nWaiting for at most ${LONGEST_SIGN_IN_IN_MINUTES} minutes. Press Control and C to stop`

export const readRedirect = (
  { method, path, code, state, error }: RedirectRequest,
  expectedState: string,
): RedirectAnswer => {
  const isAnswer = method === 'GET' && path === REDIRECT_PATH && (code !== null || error !== null)
  if (!isAnswer) return { outcome: 'ignored' }
  if (error === REFUSED_BY_PERSON) return failed('You refused the access to Gmail. Nothing was saved')
  if (error !== null) {
    return failed(
      `Google stopped the sign-in (${GOOGLE_ERROR_NAME.test(error) ? error : 'unknown error'}). Nothing was saved`,
    )
  }
  return code !== null && state === expectedState
    ? { outcome: 'code', code }
    : failed(`This answer does not belong to the sign-in that you started. Nothing was saved. ${CONNECT_AGAIN}`)
}

export const SIGN_IN_TOOK_TOO_LONG: Failure = failed(
  `Nobody finished the sign-in within ${LONGEST_SIGN_IN_IN_MINUTES} minutes. ${CONNECT_AGAIN}`,
)

const grantSchema = z.object({ refresh_token: z.string().min(1).nullish(), scope: z.string().nullish() })

export const readGrantParts = (grant: unknown): { mayReadGmail: boolean; refreshToken: string | null } => {
  const { refresh_token: refreshToken, scope } = grantSchema.safeParse(grant).data ?? {}
  return {
    mayReadGmail: scope?.split(' ').includes(GMAIL_READ_ONLY_SCOPE) ?? false,
    refreshToken: refreshToken ?? null,
  }
}

export const readGrantedToken = (grant: unknown): SavedToken => {
  const { mayReadGmail, refreshToken } = readGrantParts(grant)
  if (!mayReadGmail) {
    return failed(`Google gave no permission to read Gmail. Nothing was saved. ${CONNECT_AGAIN}`)
  }
  return refreshToken
    ? { outcome: 'read', refreshToken }
    : failed(`Google sent no sign-in that can be saved. ${CONNECT_AGAIN}`)
}

const savedTokenSchema = z.object({ refreshToken: z.string().min(1) })

export const writeSavedToken = (refreshToken: string): string => `${JSON.stringify({ refreshToken })}\n`

export const readSavedToken = (text: string | null): SavedToken => {
  const saved = savedTokenSchema.safeParse(parseJson(text ?? ''))
  return saved.success
    ? { outcome: 'read', refreshToken: saved.data.refreshToken }
    : failed(`This computer is not connected to Gmail. Run ${CONNECT_COMMAND} first`)
}

export const CONNECTED = 'Connected to Gmail. This tool can only read. Run vp run gmail-fetch to fetch emails'

export const describeUnwrittenFile = (path: string, errorCode: string): string =>
  `The file ${path} could not be written (${errorCode})`
