import type { SignedInPerson, StoredSession } from './people.ts'
import type { ServerSettings } from './serverSettings.ts'
import { decideSignIn } from './signIn.ts'

export type SessionDecision = { outcome: 'valid'; mustWriteUse: boolean } | { outcome: 'ended' }

export type KnownSession = { tokenHash: string; knownAt: string }

export type LimitsOfEnded = { lastUseOfSession: string; startOfSession: string }

export type Cookie = {
  name: string
  attributes: { httpOnly: true; secure: true; sameSite: 'lax'; path: '/'; maxAge: number }
}

export const LONGEST_TIME_WITHOUT_USE_IN_MINUTES = 60
export const LONGEST_SESSION_IN_MINUTES = 8 * 60
export const MOST_REMEMBERED_SESSIONS = 1000

const LIFE_OF_ATTEMPT_COOKIE_IN_MINUTES = 60
const TIME_A_SESSION_STAYS_JUST_KNOWN_IN_MINUTES = 5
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

export const decideVisit = (
  { session, person }: { session: StoredSession; person: SignedInPerson },
  settings: Pick<ServerSettings, 'signInAddresses'>,
  now: Date,
): SessionDecision =>
  decideSignIn(person, settings).outcome === 'allowed' ? decideSession(session, now) : { outcome: 'ended' }

const isJustKnown = ({ knownAt }: KnownSession, now: Date): boolean =>
  minutesBetween(knownAt, now) < TIME_A_SESSION_STAYS_JUST_KNOWN_IN_MINUTES

export const wasJustKnown = (known: KnownSession[], tokenHash: string, now: Date): boolean =>
  known.some((session) => session.tokenHash === tokenHash && isJustKnown(session, now))

export const forgetSession = (known: KnownSession[], tokenHash: string): KnownSession[] =>
  known.filter((session) => session.tokenHash !== tokenHash)

export const rememberSession = (known: KnownSession[], tokenHash: string, now: Date): KnownSession[] => {
  const others = forgetSession(known, tokenHash).filter((session) => isJustKnown(session, now))
  return [...others, { tokenHash, knownAt: now.toISOString() }].slice(-MOST_REMEMBERED_SESSIONS)
}

const subtractMinutes = (now: Date, minutes: number): string =>
  new Date(now.getTime() - minutes * MILLISECONDS_PER_MINUTE).toISOString()

export const findLimitsOfEnded = (now: Date): LimitsOfEnded => ({
  lastUseOfSession: subtractMinutes(now, LONGEST_TIME_WITHOUT_USE_IN_MINUTES),
  startOfSession: subtractMinutes(now, LONGEST_SESSION_IN_MINUTES),
})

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
export const ATTEMPT_COOKIE = describeCookie('sign-in', LIFE_OF_ATTEMPT_COOKIE_IN_MINUTES)
