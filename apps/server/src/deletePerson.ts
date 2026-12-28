import {
  describeDeletion,
  reportPermissionLeft,
  reportTracesLeft,
  type DeletionAnswer,
} from '@open-requests/core/accountMessages'
import type { Failure } from '@open-requests/core/commandResult'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import type { GoogleSignIn } from '@open-requests/gmail/googleClient'
import type { People } from '@open-requests/store/people'
import { openToken } from '@open-requests/store/sealedToken'
import type { PersonFetches } from './personFetches.ts'

export type DeletePersonParts = {
  google: Pick<GoogleSignIn, 'revokeAccess'>
  people: Pick<People, 'readConnection' | 'deletePerson' | 'removeTraces'>
  settings: Pick<ServerSettings, 'tokenKey' | 'tokenKeyBefore'>
  fetches: Pick<PersonFetches, 'forget'>
  reportFailure: (description: string) => void
}

const NOTHING_TO_WITHDRAW = { outcome: 'withdrawn' } as const

export const deletePerson = async (
  personId: string,
  { google, people, settings, fetches, reportFailure }: DeletePersonParts,
): Promise<DeletionAnswer | Failure> => {
  const read = await people.readConnection(personId)
  if (read.outcome === 'failed') return read
  const deleted = await people.deletePerson(personId)
  if (deleted.outcome === 'failed') return deleted
  fetches.forget(personId)
  const cleaned = await people.removeTraces()
  if (cleaned.outcome === 'failed') reportFailure(reportTracesLeft(cleaned.reason))
  if (read.outcome === 'missing') return describeDeletion(NOTHING_TO_WITHDRAW)
  const opened = openToken(read.connection.sealedToken, personId, settings)
  const withdrawal =
    opened.outcome === 'failed'
      ? { outcome: 'failed' as const, cause: opened.reason }
      : await google.revokeAccess(opened.token)
  if (withdrawal.outcome === 'failed') reportFailure(reportPermissionLeft(withdrawal.cause))
  return describeDeletion(withdrawal)
}
