import { LONGEST_SIGN_IN_IN_MINUTES } from './gmailSignIn.ts'
import type { StoredSession } from './people.ts'

export type SessionDecision = { outcome: 'valid'; mustWriteUse: boolean } | { outcome: 'ended' }

export type Cookie = {
  name: string
  attributes: { httpOnly: true; secure: true; sameSite: 'lax'; path: '/'; maxAge: number }
}

export const LONGEST_TIME_WITHOUT_USE_IN_MINUTES = 60
export const LONGEST_SESSION_IN_MINUTES = 8 * 60

const SHORTEST_TIME_BETWEEN_WRITES_IN_MINUTES = 1
const MILLISECONDS_PER_MINUTE = 60_000
const SECONDS_PER_MINUTE = 60

const minutesBetween = (earlier: string, later: Date): number =>
  (later.getTime() - Date.parse(earlier)) / MILLISECONDS_PER_MINUTE

export const decideSession = ({ createdAt, lastUsedAt }: StoredSession, now: Date): SessionDecision => {
  const minutesWithoutUse = minutesBetween(lastUsedAt, now)
  const isValid =
    minutesWithoutUse < LONGEST_TIME_WITHOUT_USE_IN_MINUTES &&
    minutesBetween(createdAt, now) < LONGEST_SESSION_IN_MINUTES
  return isValid
    ? { outcome: 'valid', mustWriteUse: minutesWithoutUse >= SHORTEST_TIME_BETWEEN_WRITES_IN_MINUTES }
    : { outcome: 'ended' }
}

const describeCookie = (name: string, lifetimeInMinutes: number): Cookie => ({
  name: `__Host-${name}`,
  attributes: {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: lifetimeInMinutes * SECONDS_PER_MINUTE,
  },
})

export const SESSION_COOKIE = describeCookie('session', LONGEST_SESSION_IN_MINUTES)
export const ATTEMPT_COOKIE = describeCookie('sign-in', LONGEST_SIGN_IN_IN_MINUTES)
