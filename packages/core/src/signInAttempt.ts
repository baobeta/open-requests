import { z } from 'zod'
import { LONGEST_SIGN_IN_IN_MINUTES } from './gmailSignIn.ts'
import { parseJson } from './json.ts'

export type SignInAttempt = {
  state: string
  codeVerifier: string
  nonce: string
  askedForPermission: boolean
  createdAt: string
}

export type UsedSignIn = { state: string; usedAt: string }

export const MOST_REMEMBERED_SIGN_INS = 1000

const LONGEST_SIGN_IN_IN_MILLISECONDS = LONGEST_SIGN_IN_IN_MINUTES * 60_000

const requiredText = z.string().min(1)

const attemptSchema: z.ZodType<SignInAttempt> = z.object({
  state: requiredText,
  codeVerifier: requiredText,
  nonce: requiredText,
  askedForPermission: z.boolean(),
  createdAt: z.iso.datetime(),
})

export const writeSignInAttempt = (attempt: SignInAttempt): string => JSON.stringify(attempt)

export const readSignInAttempt = (text: string): SignInAttempt | null =>
  attemptSchema.safeParse(parseJson(text)).data ?? null

export const isWithinLongestSignIn = (startedAt: string, now: Date): boolean =>
  now.getTime() - Date.parse(startedAt) <= LONGEST_SIGN_IN_IN_MILLISECONDS

export const takeSignIn = (
  used: UsedSignIn[],
  state: string,
  now: Date,
): { isFirstUse: boolean; used: UsedSignIn[] } => {
  const remembered = used.filter(({ usedAt }) => isWithinLongestSignIn(usedAt, now))
  if (remembered.some((earlier) => earlier.state === state)) return { isFirstUse: false, used: remembered }
  const added = [...remembered, { state, usedAt: now.toISOString() }]
  return { isFirstUse: true, used: added.slice(-MOST_REMEMBERED_SIGN_INS) }
}
