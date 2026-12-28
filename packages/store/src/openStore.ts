import type { Failure } from '@open-requests/core/commandResult'
import { chooseDatabase } from '@open-requests/core/databaseChoice'
import type { MailboxKind } from '@open-requests/core/mailboxChoice'
import { describeUnopenedDatabase } from '@open-requests/core/storeFailure'
import { nameCause } from './errorCause.ts'
import { openDatabase } from './openDatabase.ts'
import { createStore } from './postgresStore.ts'
import type { Store } from './store.ts'

export const openStore = (
  environment: Record<string, string | undefined>,
  mailbox: MailboxKind,
): { outcome: 'opened'; store: Store } | Failure => {
  const choice = chooseDatabase(environment)
  if (choice.outcome === 'failed') return choice
  try {
    return { outcome: 'opened', store: createStore(openDatabase(choice), mailbox) }
  } catch (error) {
    return describeUnopenedDatabase(nameCause(error))
  }
}
