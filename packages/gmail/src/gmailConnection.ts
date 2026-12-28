import { randomBytes } from 'node:crypto'
import type { CommandResult, Failure } from '@open-requests/core/commandResult'
import { writeLastFetch } from '@open-requests/core/fetchedMail'
import {
  describeFetchedMail,
  readFetchWish,
  readOwnAddress,
  readThreadPage,
  UNKNOWN_GMAIL_ANSWER,
  type FetchOptions,
  type FetchWish,
} from '@open-requests/core/gmailFetch'
import {
  askToSignIn,
  CONNECTED,
  readGoogleClient,
  readGrantedToken,
  readSavedToken,
  writeSavedToken,
  type GoogleClient,
} from '@open-requests/core/gmailSignIn'
import { convertGmailThreads, countEmails } from '@open-requests/core/gmailThread'
import {
  describeGoogleProblem,
  MOST_PAUSES_IN_A_ROW,
  mustWaitForGoogle,
  PAUSE_IN_MINUTES,
  PAUSE_NOTICE,
  type GoogleProblem,
} from '@open-requests/core/googleProblem'
import { decodeBody, readGoogleProblem, type GmailReader, type SignIn } from './googleClient.ts'
import { readMailFile, writeMailFile } from '@open-requests/files/mailFiles'
import type { Store } from '@open-requests/store/store'
import { awaitRedirect } from './signInRedirect.ts'

export const MILLISECONDS_PER_MINUTE = 60_000

const STATE_LENGTH_IN_BYTES = 32
const THREADS_AT_ONCE = 5

type Say = (text: string) => void

type Answered<Answer> = { outcome: 'answered'; answer: Answer }

type Refused = { outcome: 'refused'; problem: GoogleProblem }

type FoundThreads = { ids: string[]; hasMore: boolean }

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

const explainRefusal = ({ problem }: Refused): Failure => ({
  outcome: 'failed',
  reason: describeGoogleProblem(problem),
})

const askGoogle = async <Answer>(ask: () => Promise<Answer>): Promise<Answered<Answer> | Refused> => {
  try {
    return { outcome: 'answered', answer: await ask() }
  } catch (error) {
    return { outcome: 'refused', problem: readGoogleProblem(error) }
  }
}

const askGooglePatiently = async <Answer>(
  ask: () => Promise<Answer>,
  { pause, say }: Pick<FetchParts, 'pause' | 'say'>,
  pausesLeft = MOST_PAUSES_IN_A_ROW,
): Promise<Answered<Answer> | Failure> => {
  const asked = await askGoogle(ask)
  if (asked.outcome === 'answered') return asked
  if (pausesLeft === 0 || !mustWaitForGoogle(asked.problem)) return explainRefusal(asked)
  say(PAUSE_NOTICE)
  await pause(PAUSE_IN_MINUTES * MILLISECONDS_PER_MINUTE)
  return askGooglePatiently(ask, { pause, say }, pausesLeft - 1)
}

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

const findThreads = async (
  gmail: GmailReader,
  { query, limit }: FetchWish,
  parts: FetchParts,
): Promise<FoundThreads | Failure> => {
  const ids: string[] = []
  let pageToken: string | undefined
  do {
    const wish = { query, limit: limit - ids.length, pageToken }
    const listed = await askGooglePatiently(() => gmail.listThreads(wish), parts)
    if (listed.outcome === 'failed') return listed
    const page = readThreadPage(listed.answer)
    if (page === null) return UNKNOWN_GMAIL_ANSWER
    ids.push(...page.ids)
    pageToken = page.nextPageToken ?? undefined
  } while (pageToken !== undefined && ids.length < limit)
  return { ids, hasMore: pageToken !== undefined }
}

const readThreads = async (gmail: GmailReader, ids: string[], parts: FetchParts): Promise<unknown[] | Failure> => {
  const threads: unknown[] = []
  for (let start = 0; start < ids.length; start += THREADS_AT_ONCE) {
    const group = ids.slice(start, start + THREADS_AT_ONCE)
    const read = await askGooglePatiently(() => Promise.all(group.map((id) => gmail.readThread(id))), parts)
    if (read.outcome === 'failed') return read
    threads.push(...read.answer)
  }
  return threads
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
  const profile = await askGooglePatiently(() => gmail.readProfile(), parts)
  if (profile.outcome === 'failed') return profile
  const ownAddress = readOwnAddress(profile.answer)
  if (ownAddress === null) return UNKNOWN_GMAIL_ANSWER
  const found = await findThreads(gmail, wish, parts)
  if ('outcome' in found) return found
  const gmailThreads = await readThreads(gmail, found.ids, parts)
  if ('outcome' in gmailThreads) return gmailThreads
  const converted = convertGmailThreads(gmailThreads, { ownAddress, decodeBody })
  if (converted.outcome === 'failed') return converted
  const { threads, withoutTextCount } = converted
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
      hasMore: found.hasMore,
    }),
  }
}
