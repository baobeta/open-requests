import type { AiLimits, SpentCents, TokensUsed } from '@open-requests/core/aiSpending'
import type { Failure } from '@open-requests/core/commandResult'
import type { KeepRule } from '@open-requests/core/oldEmails'
import type {
  GmailConnection,
  GoogleIdentity,
  KnownPerson,
  SignedInPerson,
  SignInAttempt,
  StoredSession,
  TokenChange,
} from '@open-requests/core/people'
import type { StoredThread } from '@open-requests/core/threadChecks'
import type { Saved, Store } from './store.ts'

type Missing = { outcome: 'missing' }

export type NewToken = { seal: (personId: string) => string }

export type SavedToken = { canOpen: (sealedToken: string, personId: string) => boolean }

export type CostOfCheck = { day: string; finder: string; tokens: TokensUsed; cents: number }

export type HighestPrice = Pick<CostOfCheck, 'day' | 'finder' | 'cents'>

export type Spending = {
  reserve: (
    price: HighestPrice,
    limits: AiLimits,
  ) => Promise<{ outcome: 'reserved' } | { outcome: 'limit-reached' } | Failure>
  readCents: (day: string) => Promise<({ outcome: 'read' } & SpentCents) | Failure>
  add: (cost: CostOfCheck) => Promise<Saved | { outcome: 'person-is-gone' } | Failure>
}

export type People = {
  saveAttempt: (attempt: SignInAttempt) => Promise<Saved | Failure>
  takeAttempt: (stateHash: string) => Promise<{ outcome: 'taken'; attempt: SignInAttempt } | Missing | Failure>
  signIn: (
    identity: Pick<GoogleIdentity, 'subject' | 'address'>,
    token: NewToken | SavedToken,
    now: string,
  ) => Promise<{ outcome: 'signed-in'; person: SignedInPerson } | { outcome: 'no-token' } | Failure>
  startSession: (personId: string, tokenHash: string, now: string) => Promise<Saved | Failure>
  readSession: (
    tokenHash: string,
  ) => Promise<{ outcome: 'read'; session: StoredSession; person: SignedInPerson } | Missing | Failure>
  touchSession: (tokenHash: string, now: string) => Promise<Saved | Failure>
  endSession: (tokenHash: string) => Promise<Saved | Failure>
  readPerson: (personId: string) => Promise<{ outcome: 'read'; person: KnownPerson } | Missing | Failure>
  readConnection: (personId: string) => Promise<{ outcome: 'read'; connection: GmailConnection } | Missing | Failure>
  readMailbox: (
    personId: string,
  ) => Promise<{ outcome: 'read'; connection: GmailConnection; threads: StoredThread[] } | Missing | Failure>
  changeToken: (
    personId: string,
    seenSealedToken: string,
    change: TokenChange,
  ) => Promise<Saved | { outcome: 'other-token-is-there' } | Failure>
  requireSignIn: (subject: string) => Promise<Saved | Missing | Failure>
  deletePerson: (personId: string) => Promise<Saved | Failure>
  removeOldThreads: (rule: KeepRule) => Promise<{ outcome: 'removed'; count: number } | Failure>
  removeTraces: () => Promise<Saved | Failure>
  storeOf: (personId: string) => Store
  spendingOf: (personId: string) => Spending
  close: () => Promise<void>
}
