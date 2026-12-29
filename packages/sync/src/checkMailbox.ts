import { NOTHING_KNOWN } from '@open-requests/core/gmailChanges'
import {
  chooseKindOfFetch,
  findNextCheck,
  LONGEST_CHECK_IN_MINUTES,
  mayCheckMailbox,
  mustReadEverything,
  nameProblemOfCheck,
  planAfterNewSignIn,
  planAfterProblem,
  type EndOfCheck,
  type ProblemOfCheck,
} from '@open-requests/core/mailboxCheck'
import type { GmailConnection } from '@open-requests/core/people'
import { buildFetchWish, describeFetch } from '@open-requests/core/personFetch'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import type { GmailReader } from '@open-requests/gmail/googleClient'
import { readChanges, readGmail, type TooOld, type Waiting } from '@open-requests/gmail/readGmail'
import type { CheckedMail, Jobs, TakenJob } from '@open-requests/store/jobs'
import type { People } from '@open-requests/store/people'
import { openToken, sealToken } from '@open-requests/store/sealedToken'

export type CheckParts = {
  people: Pick<People, 'readPerson' | 'readConnection' | 'changeToken' | 'storeOf'>
  jobs: Pick<Jobs, 'finishJob' | 'releaseJob' | 'failJob'>
  settings: Pick<ServerSettings, 'label' | 'signInAddresses' | 'checkEveryMinutes' | 'tokenKey' | 'tokenKeyBefore'>
  createReader: (refreshToken: string) => GmailReader
  pause: Waiting['pause']
  readCurrentTime: () => Date
  signal: AbortSignal
  longestCheck?: number
}

type Problem = { outcome: 'problem'; problem: ProblemOfCheck }

type TokenReplaced = { outcome: 'token-replaced' }

type Interrupted = { outcome: 'interrupted' }

type UsableToken = { outcome: 'opened'; token: string; sealedToken: string }

const LONGEST_CHECK_IN_MILLISECONDS = LONGEST_CHECK_IN_MINUTES * 60_000
const TOO_OLD: TooOld = { outcome: 'too-old' }
const INTERRUPTED: Interrupted = { outcome: 'interrupted' }

const problemOf = (problem: ProblemOfCheck): Problem => ({ outcome: 'problem', problem })

export const checkMailbox = async (job: TakenJob, parts: CheckParts): Promise<EndOfCheck> => {
  const { people, jobs, settings, createReader, pause, readCurrentTime, signal } = parts
  const { longestCheck = LONGEST_CHECK_IN_MILLISECONDS } = parts
  const { personId } = job

  const askForSignIn = async (seenToken: string): Promise<Problem | TokenReplaced> => {
    const changed = await people.changeToken(personId, seenToken, { needsSignIn: true })
    if (changed.outcome === 'failed') return problemOf('database')
    return changed.outcome === 'saved' ? problemOf('sign-in') : { outcome: 'token-replaced' }
  }

  const prepareToken = async (sealedToken: string): Promise<UsableToken | Problem | TokenReplaced> => {
    const opened = openToken(sealedToken, personId, settings)
    if (opened.outcome === 'failed') return askForSignIn(sealedToken)
    const { token } = opened
    if (!opened.mustBeSealedAgain) return { outcome: 'opened', token, sealedToken }
    const newSealedToken = sealToken(token, personId, settings.tokenKey)
    const changed = await people.changeToken(personId, sealedToken, { sealedToken: newSealedToken })
    if (changed.outcome === 'failed') return problemOf('database')
    return changed.outcome === 'saved'
      ? { outcome: 'opened', token, sealedToken: newSealedToken }
      : { outcome: 'token-replaced' }
  }

  const readMail = async (
    connection: GmailConnection,
  ): Promise<{ outcome: 'read'; mail: CheckedMail } | Problem | TokenReplaced | Interrupted> => {
    const stored = await people.storeOf(personId).readThreads()
    if (stored.outcome === 'failed') return problemOf('database')
    const prepared = await prepareToken(connection.sealedToken)
    if (prepared.outcome !== 'opened') return prepared
    const wish = buildFetchWish(settings)
    const waiting: Waiting = { pause, signal: AbortSignal.any([signal, AbortSignal.timeout(longestCheck)]) }
    const gmail = createReader(prepared.token)
    const storedIds = stored.threads.map(({ thread }) => thread.id)
    const fetching = chooseKindOfFetch({ ...connection, storedIds }, settings, readCurrentTime())
    const changes =
      fetching.kind === 'changes'
        ? await readChanges(gmail, { ...fetching.lastFetch, ...wish, historyId: fetching.historyId }, waiting)
        : TOO_OLD
    const isFullFetch = mustReadEverything(changes)
    const read = isFullFetch
      ? await readGmail(gmail, wish, waiting, { ...NOTHING_KNOWN, threadIds: storedIds })
      : changes
    if (read.outcome === 'stopped' && signal.aborted) return INTERRUPTED
    if (read.outcome !== 'read') {
      const problem = nameProblemOfCheck(read)
      return problem === 'sign-in' ? askForSignIn(prepared.sealedToken) : problemOf(problem)
    }
    const { threads, lastEmailAtOf, historyId } = read
    const lastFetch = describeFetch(read, wish, readCurrentTime().toISOString())
    return {
      outcome: 'read',
      mail: { threads, lastEmailAtOf, lastFetch, historyId, isFullFetch },
    }
  }

  const checkAllowed = async (connection: GmailConnection, lastOpenedAt: string): Promise<EndOfCheck> => {
    const read = await readMail(connection)
    if (read.outcome === 'problem' || read.outcome === 'interrupted') return read
    const now = readCurrentTime()
    const end =
      read.outcome === 'read'
        ? { nextDueAt: findNextCheck(settings, lastOpenedAt, now), mail: read.mail }
        : { nextDueAt: planAfterNewSignIn(now), mail: null }
    const finished = await jobs.finishJob(job, end)
    if (finished.outcome === 'failed') return problemOf('database')
    if (finished.outcome === 'job-lost') return finished
    return read.outcome === 'read' ? { outcome: 'checked' } : read
  }

  const known = await people.readPerson(personId)
  if (known.outcome === 'failed') return known
  const connected = await people.readConnection(personId)
  if (connected.outcome === 'failed') return connected
  if (known.outcome === 'missing' || connected.outcome === 'missing') return { outcome: 'job-lost' }

  const { address, lastSignedInAt } = known.person
  const { connection } = connected
  const person = { address, lastOpenedAt: lastSignedInAt, needsSignIn: connection.needsSignIn }
  if (!mayCheckMailbox(person, settings, readCurrentTime())) {
    const ended = await jobs.finishJob(job, { nextDueAt: null, mail: null })
    return ended.outcome === 'saved' ? { outcome: 'not-allowed' } : ended
  }

  const end = await checkAllowed(connection, lastSignedInAt).catch(() => problemOf('unexpected'))
  if (end.outcome === 'interrupted') {
    const released = await jobs.releaseJob(job, { nextDueAt: readCurrentTime().toISOString() })
    return released.outcome === 'failed' ? released : end
  }
  if (end.outcome === 'job-lost' && signal.aborted) return INTERRUPTED
  if (end.outcome !== 'problem') return end
  const { problem } = end
  const plan = planAfterProblem({ tries: job.tries, problem }, settings, lastSignedInAt, readCurrentTime())
  const noted = await jobs.failJob(job, { problem, tries: plan.tries, nextDueAt: plan.dueAt })
  return noted.outcome === 'saved' ? end : noted
}
