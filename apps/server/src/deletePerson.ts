import {
  describeDeletion,
  reportPermissionLeft,
  reportTracesLeft,
  type DeletionAnswer,
} from '@open-requests/core/accountMessages'
import type { Failure } from '@open-requests/core/commandResult'
import type { Withdrawal } from '@open-requests/core/signIn'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import type { GoogleSignIn } from '@open-requests/gmail/googleClient'
import type { People } from '@open-requests/store/people'
import { openToken } from '@open-requests/store/sealedToken'
import type { Checks } from '@open-requests/sync/startChecks'

export type DeletePersonParts = {
  google: Pick<GoogleSignIn, 'revokeAccess'>
  people: Pick<People, 'readConnection' | 'deletePerson' | 'removeTraces'>
  settings: Pick<ServerSettings, 'tokenKey' | 'tokenKeyBefore'>
  checks: Pick<Checks, 'stopCheckOf'>
  reportFailure: (description: string) => void
}

const NOTHING_TO_WITHDRAW: Withdrawal = { outcome: 'withdrawn' }

const withdrawPermission = async (
  personId: string,
  sealedToken: string,
  { google, settings, reportFailure }: Pick<DeletePersonParts, 'google' | 'settings' | 'reportFailure'>,
): Promise<Withdrawal> => {
  const opened = openToken(sealedToken, personId, settings)
  const withdrawal: Withdrawal =
    opened.outcome === 'failed' ? { outcome: 'failed', cause: opened.reason } : await google.revokeAccess(opened.token)
  if (withdrawal.outcome === 'failed') reportFailure(reportPermissionLeft(withdrawal.cause))
  return withdrawal
}

export const deletePerson = async (personId: string, parts: DeletePersonParts): Promise<DeletionAnswer | Failure> => {
  const { people, checks, reportFailure } = parts
  const read = await people.readConnection(personId)
  if (read.outcome === 'failed') return read
  const deleted = await people.deletePerson(personId)
  if (deleted.outcome === 'failed') return deleted
  checks.stopCheckOf(personId)
  const withdrawal =
    read.outcome === 'missing'
      ? NOTHING_TO_WITHDRAW
      : await withdrawPermission(personId, read.connection.sealedToken, parts)
  const cleaned = await people.removeTraces()
  if (cleaned.outcome === 'failed') reportFailure(reportTracesLeft(cleaned.reason))
  return describeDeletion(withdrawal)
}
