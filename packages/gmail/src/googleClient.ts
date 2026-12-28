import { gmail } from '@googleapis/gmail'
import { CodeChallengeMethod, OAuth2Client, type OAuth2ClientOptions } from 'google-auth-library'
import { GMAIL_READ_ONLY_SCOPE, type GoogleClient } from '@open-requests/core/gmailSignIn'
import type { GoogleProblem } from '@open-requests/core/googleProblem'

export type StartedSignIn = { address: string; exchangeCode: (code: string) => Promise<unknown> }

export type SignIn = { start: (redirectAddress: string, state: string) => Promise<StartedSignIn> }

export type GmailReader = {
  readProfile: () => Promise<unknown>
  listThreads: (wish: { query: string; limit: number; pageToken: string | undefined }) => Promise<unknown>
  readThread: (id: string) => Promise<unknown>
}

type GoogleAddresses = Pick<OAuth2ClientOptions, 'endpoints'> & { rootUrl?: string }

const SIGNED_IN_PERSON = 'me'
const SIGN_IN_WITHOUT_PROOF = 'The sign-in was not started, because no proof could be made for it'
const ENCODING_OF_OLD_EMAILS = 'windows-1252'

export const createSignIn = (client: GoogleClient, { endpoints }: GoogleAddresses = {}): SignIn => ({
  start: async (redirectAddress, state) => {
    const google = new OAuth2Client({ ...client, redirectUri: redirectAddress, ...(endpoints && { endpoints }) })
    const { codeVerifier, codeChallenge } = await google.generateCodeVerifierAsync()
    if (!codeChallenge) throw new Error(SIGN_IN_WITHOUT_PROOF)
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

export const readGoogleProblem = (error: unknown): GoogleProblem => {
  const { status, code, response } = error as { status?: number; code?: unknown; response?: { data?: unknown } }
  return { status, code: typeof code === 'string' ? code : undefined, answer: response?.data }
}

export const decodeBody = (data: string): string => {
  const bytes = Buffer.from(data, 'base64url')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder(ENCODING_OF_OLD_EMAILS).decode(bytes)
  }
}
