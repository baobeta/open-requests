import { z } from 'zod'

export type GoogleClient = { clientId: string; clientSecret: string }

export const GMAIL_READ_ONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'
export const PERMISSIONS_AT_GOOGLE = 'myaccount.google.com/permissions'
export const LONGEST_SIGN_IN_IN_MINUTES = 5

const grantSchema = z.object({ refresh_token: z.string().min(1).nullish(), scope: z.string().nullish() })

export const readGrantParts = (grant: unknown): { mayReadGmail: boolean; refreshToken: string | null } => {
  const { refresh_token: refreshToken, scope } = grantSchema.safeParse(grant).data ?? {}
  return {
    mayReadGmail: scope?.split(' ').includes(GMAIL_READ_ONLY_SCOPE) ?? false,
    refreshToken: refreshToken ?? null,
  }
}
