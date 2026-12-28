import { randomBytes } from 'node:crypto'
import { gmail } from '@googleapis/gmail'
import { CodeChallengeMethod, OAuth2Client, type OAuth2ClientOptions } from 'google-auth-library'
import { GMAIL_READ_ONLY_SCOPE, type GoogleClient } from '@open-requests/core/gmailSignIn'
import { isAlreadyWithdrawn, nameCauseAtGoogle, type GoogleProblem } from '@open-requests/core/googleProblem'
import type { GoogleIdentity, SignInAttempt } from '@open-requests/core/people'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import {
  buildSignInWish,
  describeReturnAddress,
  readGrant,
  readIdentity,
  refuseAfterProblem,
  refuseIdentity,
  type Refused,
} from '@open-requests/core/signIn'

export type StartedSignIn = { address: string; exchangeCode: (code: string) => Promise<unknown> }

export type SignIn = { start: (redirectAddress: string, state: string) => Promise<StartedSignIn> }

export type StartedGoogleSignIn = { address: string; state: string } & Pick<SignInAttempt, 'nonce' | 'codeVerifier'>

export type FinishedGoogleSignIn =
  | { outcome: 'finished'; identity: GoogleIdentity; grant: ReturnType<typeof readGrant> }
  | Refused

export type GoogleSignIn = {
  start: (asksForPermission: boolean) => Promise<StartedGoogleSignIn>
  finish: (code: string, started: Pick<SignInAttempt, 'nonce' | 'codeVerifier'>) => Promise<FinishedGoogleSignIn>
  revokeAccess: (refreshToken: string) => Promise<{ outcome: 'withdrawn' } | { outcome: 'failed'; cause: string }>
}

export type GmailReader = {
  readProfile: () => Promise<unknown>
  listThreads: (wish: { query: string; limit: number; pageToken: string | undefined }) => Promise<unknown>
  readThread: (id: string) => Promise<unknown>
}

export type GoogleAddresses = Pick<OAuth2ClientOptions, 'endpoints'> & { rootUrl?: string }

export type Answered<Answer> = { outcome: 'answered'; answer: Answer }

export type RefusedByGoogle = { outcome: 'refused'; problem: GoogleProblem }

const SIGNED_IN_PERSON = 'me'
const SECRET_LENGTH_IN_BYTES = 32
const SIGN_IN_WITHOUT_PROOF = 'The sign-in was not started, because no proof could be made for it'
const ENCODING_OF_OLD_EMAILS = 'windows-1252'

export const readGoogleProblem = (error: unknown): GoogleProblem => {
  const { status, code, response } = error as { status?: number; code?: unknown; response?: { data?: unknown } }
  return { status, code: typeof code === 'string' ? code : undefined, answer: response?.data }
}

export const askGoogle = async <Answer>(ask: () => Promise<Answer>): Promise<Answered<Answer> | RefusedByGoogle> => {
  try {
    return { outcome: 'answered', answer: await ask() }
  } catch (error) {
    return { outcome: 'refused', problem: readGoogleProblem(error) }
  }
}

const createProof = async (google: OAuth2Client): Promise<{ codeVerifier: string; codeChallenge: string }> => {
  const { codeVerifier, codeChallenge } = await google.generateCodeVerifierAsync()
  if (!codeChallenge) throw new Error(SIGN_IN_WITHOUT_PROOF)
  return { codeVerifier, codeChallenge }
}

const createSecret = (): string => randomBytes(SECRET_LENGTH_IN_BYTES).toString('base64url')

export const createSignIn = (client: GoogleClient, { endpoints }: GoogleAddresses = {}): SignIn => ({
  start: async (redirectAddress, state) => {
    const google = new OAuth2Client({ ...client, redirectUri: redirectAddress, ...(endpoints && { endpoints }) })
    const { codeVerifier, codeChallenge } = await createProof(google)
    return {
      address: google.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent',
        scope: GMAIL_READ_ONLY_SCOPE,
        state,
        code_challenge_method: CodeChallengeMethod.S256,
        code_challenge: codeChallenge,
      }),
      exchangeCode: async (code) => (await google.getToken({ code, codeVerifier })).tokens,
    }
  },
})

export const createGoogleSignIn = (
  settings: Pick<ServerSettings, 'client' | 'publicAddress'>,
  { endpoints }: GoogleAddresses = {},
): GoogleSignIn => {
  const google = new OAuth2Client({
    ...settings.client,
    redirectUri: describeReturnAddress(settings),
    ...(endpoints && { endpoints }),
  })
  return {
    start: async (asksForPermission) => {
      const { codeVerifier, codeChallenge } = await createProof(google)
      const secrets = { state: createSecret(), nonce: createSecret(), codeChallenge }
      const { redirectAddress, scopes, state, nonce } = buildSignInWish(settings, secrets, asksForPermission)
      const address = google.generateAuthUrl({
        access_type: 'offline',
        redirect_uri: redirectAddress,
        scope: scopes,
        state,
        nonce,
        code_challenge_method: CodeChallengeMethod.S256,
        code_challenge: codeChallenge,
        ...(asksForPermission && { prompt: 'consent' }),
      })
      return { address, state, nonce, codeVerifier }
    },
    finish: async (code, { codeVerifier, nonce }) => {
      const exchanged = await askGoogle(() => google.getToken({ code, codeVerifier }))
      if (exchanged.outcome === 'refused') return refuseAfterProblem(exchanged.problem)
      const { tokens } = exchanged.answer
      const checked = await askGoogle(() =>
        google.verifyIdToken({ idToken: tokens.id_token ?? '', audience: settings.client.clientId }),
      )
      if (checked.outcome === 'refused') return refuseIdentity(checked.problem)
      const read = readIdentity(checked.answer.getPayload(), { nonce })
      return read.outcome === 'refused'
        ? read
        : { outcome: 'finished', identity: read.identity, grant: readGrant(tokens) }
    },
    revokeAccess: async (refreshToken) => {
      const revoked = await askGoogle(() => google.revokeToken(refreshToken))
      return revoked.outcome === 'answered' || isAlreadyWithdrawn(revoked.problem)
        ? { outcome: 'withdrawn' }
        : { outcome: 'failed', cause: nameCauseAtGoogle(revoked.problem) }
    },
  }
}

export const createGmailReader = (
  client: GoogleClient,
  refreshToken: string,
  { endpoints, rootUrl }: GoogleAddresses = {},
): GmailReader => {
  const auth = new OAuth2Client({ ...client, ...(endpoints && { endpoints }) })
  auth.setCredentials({ refresh_token: refreshToken })
  const { users } = gmail({ version: 'v1', auth, ...(rootUrl && { rootUrl }) })
  return {
    readProfile: async () => (await users.getProfile({ userId: SIGNED_IN_PERSON })).data,
    listThreads: async ({ query, limit, pageToken }) =>
      (
        await users.threads.list({
          userId: SIGNED_IN_PERSON,
          q: query,
          maxResults: limit,
          ...(pageToken && { pageToken }),
        })
      ).data,
    readThread: async (id) => (await users.threads.get({ userId: SIGNED_IN_PERSON, id, format: 'full' })).data,
  }
}

export const decodeBody = (data: string): string => {
  const bytes = Buffer.from(data, 'base64url')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder(ENCODING_OF_OLD_EMAILS).decode(bytes)
  }
}
