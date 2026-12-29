import { z } from 'zod'
import type { Failure } from './commandResult.ts'

export type GoogleIdentity = { subject: string; address: string; domain: string | null }

export type SignedInPerson = { personId: string; address: string }

export type KnownPerson = SignedInPerson & { lastSignedInAt: string }

export type StoredSession = { createdAt: string; lastUsedAt: string }

export type SignInAttempt = {
  stateHash: string
  codeVerifier: string
  nonce: string
  askedForPermission: boolean
  createdAt: string
}

export type FetchOfPerson = {
  fetchedAt: string
  query: string
  label: string
  threadIds: string[]
  hasMore: boolean
  leftOutCount: number
  withoutTextCount: number
  leftOutIds: string[]
  withoutTextOf: Record<string, number>
}

export type GmailConnection = {
  sealedToken: string
  grantedAt: string
  needsSignIn: boolean
  lastFetch: FetchOfPerson | null
  historyId: string | null
  fullFetchAt: string | null
}

export type TokenChange = Partial<Pick<GmailConnection, 'sealedToken' | 'needsSignIn'>>

export const NO_CONNECTION: Failure = {
  outcome: 'failed',
  reason: 'This person is not connected to Gmail any more. Nothing was saved',
}

const MAILBOX_OF_PERSON = 'person:'

export const nameMailboxOf = (personId: string): string => `${MAILBOX_OF_PERSON}${personId}`

export const findOwnerOfMailbox = (mailboxId: string): string | null =>
  mailboxId.startsWith(MAILBOX_OF_PERSON) ? mailboxId.slice(MAILBOX_OF_PERSON.length) : null

const fetchOfPersonSchema: z.ZodType<FetchOfPerson> = z.object({
  fetchedAt: z.iso.datetime(),
  query: z.string(),
  label: z.string(),
  threadIds: z.array(z.string()),
  hasMore: z.boolean(),
  leftOutCount: z.number().default(0),
  withoutTextCount: z.number().default(0),
  leftOutIds: z.array(z.string()).default([]),
  withoutTextOf: z.record(z.string(), z.number()).default({}),
})

export const readFetchOfPerson = (stored: unknown): FetchOfPerson | null =>
  fetchOfPersonSchema.safeParse(stored).data ?? null
