import type { Failure } from '@open-requests/core/commandResult'
import type {
  ConnectionChange,
  GmailConnection,
  GoogleIdentity,
  SignedInPerson,
  SignInAttempt,
  StoredSession,
} from '@open-requests/core/people'
import type { Saved, Store } from './store.ts'

type Missing = { outcome: 'missing' }

export type SealForPerson = (personId: string) => string

export type People = {
  saveAttempt: (attempt: SignInAttempt) => Promise<Saved | Failure>
  takeAttempt: (stateHash: string) => Promise<{ outcome: 'taken'; attempt: SignInAttempt } | Missing | Failure>
  signIn: (
    identity: Pick<GoogleIdentity, 'subject' | 'address'>,
    sealToken: SealForPerson | null,
    now: string,
  ) => Promise<{ outcome: 'signed-in'; person: SignedInPerson; hasToken: boolean } | Failure>
  startSession: (personId: string, tokenHash: string, now: string) => Promise<Saved | Failure>
  readSession: (
    tokenHash: string,
  ) => Promise<{ outcome: 'read'; session: StoredSession; person: SignedInPerson } | Missing | Failure>
  touchSession: (tokenHash: string, now: string) => Promise<Saved | Failure>
  endSession: (tokenHash: string) => Promise<Saved | Failure>
  readConnection: (personId: string) => Promise<{ outcome: 'read'; connection: GmailConnection } | Missing | Failure>
  saveConnection: (personId: string, change: ConnectionChange) => Promise<Saved | Failure>
  deletePerson: (personId: string) => Promise<Saved | Failure>
  storeOf: (personId: string) => Store
}
