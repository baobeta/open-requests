import { randomBytes } from 'node:crypto'
import type { CommandResult, Failure } from '@open-requests/core/commandResult'
import { writeLastFetch } from '@open-requests/core/fetchedMail'
import { describeFetchedMail, readFetchWish, type FetchOptions } from '@open-requests/core/gmailFetch'
import {
  askToSignIn,
  CONNECTED,
  readGoogleClient,
  readGrantedToken,
  readSavedToken,
  writeSavedToken,
  type GoogleClient,
} from '@open-requests/core/gmailSignIn'
import { countEmails } from '@open-requests/core/gmailThread'
import { describeGoogleProblem } from '@open-requests/core/googleProblem'
import { askGoogle, type GmailReader, type RefusedByGoogle, type SignIn } from './googleClient.ts'
import { readMailFile, writeMailFile } from '@open-requests/files/mailFiles'
import type { Store } from '@open-requests/store/store'
import { readGmail } from './readGmail.ts'
import { awaitRedirect } from './signInRedirect.ts'

export const MILLISECONDS_PER_MINUTE = 60_000

const STATE_LENGTH_IN_BYTES = 32

type Say = (text: string) => void

export type ConnectParts = {
  environment: Record<string, string | undefined>
  createSignIn: (client: GoogleClient) => SignIn
  tokenFile: string
  longestWait: number
  say: Say
}

export type FetchParts = {
  environment: Record<string, string | undefined>
  options: FetchOptions
  createReader: (client: GoogleClient, refreshToken: string) => GmailReader
  tokenFile: string
  store: Pick<Store, 'saveThreads'>
  lastFetchFile: string
  readNow: () => Date
  pause: (milliseconds: number) => Promise<unknown>
  say: Say
}

const explainRefusal = ({ problem }: RefusedByGoogle): Failure => ({
  outcome: 'failed',
  reason: describeGoogleProblem(problem),
})

export const connectGmail = async ({
  environment,
  createSignIn,
  tokenFile,
  longestWait,
  say,
}: ConnectParts): Promise<CommandResult> => {
  const settings = readGoogleClient(environment)
  if (settings.outcome === 'failed') return settings
  const state = randomBytes(STATE_LENGTH_IN_BYTES).toString('base64url')
  const redirect = await awaitRedirect(state, longestWait)
  const { address, exchangeCode } = await createSignIn(settings.client).start(redirect.address, state)
  say(askToSignIn(address))
  const answer = await redirect.answer
  if (answer.outcome === 'failed') return answer
  const grant = await askGoogle(() => exchangeCode(answer.code))
  if (grant.outcome === 'refused') return explainRefusal(grant)
  const token = readGrantedToken(grant.answer)
  if (token.outcome === 'failed') return token
  const saved = await writeMailFile(tokenFile, writeSavedToken(token.refreshToken))
  return saved.outcome === 'failed' ? saved : { outcome: 'done', text: CONNECTED }
}

export const fetchGmail = async (parts: FetchParts): Promise<CommandResult> => {
  const { environment, options, createReader, tokenFile, store, lastFetchFile, readNow } = parts
  const wish = readFetchWish(options)
  if (wish.outcome === 'failed') return wish
  const settings = readGoogleClient(environment)
  if (settings.outcome === 'failed') return settings
  const token = readSavedToken(await readMailFile(tokenFile))
  if (token.outcome === 'failed') return token
  const gmail = createReader(settings.client, token.refreshToken)
  const read = await readGmail(gmail, wish, parts)
  if (read.outcome === 'failed') return read
  if (read.outcome === 'refused') return explainRefusal(read)
  const { ownAddress, threads, withoutTextCount, hasMore } = read
  const fetchedAt = readNow().toISOString()
  const savedThreads = await store.saveThreads(threads, fetchedAt)
  if (savedThreads.outcome === 'failed') return savedThreads
  const threadIds = threads.map(({ id }) => id)
  const lastFetch = { fetchedAt, ownAddress, query: wish.query, label: wish.label, threadIds }
  const saved = await writeMailFile(lastFetchFile, writeLastFetch(lastFetch))
  if (saved.outcome === 'failed') return saved
  return {
    outcome: 'done',
    text: describeFetchedMail({
      threadCount: threads.length,
      emailCount: countEmails(threads),
      withoutTextCount,
      hasMore,
    }),
  }
}
