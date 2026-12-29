import { z } from 'zod'
import { nameDayOfSpending } from './aiSpending.ts'
import { CLAUDE_INSTRUCTIONS_VERSION, LONGEST_CONVERSATION_IN_BYTES } from './claudePrompt.ts'
import type { Failure } from './commandResult.ts'
import type { FinderChoice } from './finder.ts'
import type { Person, Thread } from './mail.ts'
import { threadSchema } from './pageList.ts'
import type { CheckedAnswer, FinderAnswer, ThreadResult } from './questions.ts'
import { readableRows, storedTimeSchema } from './storedRows.ts'
import { countOf } from './wording.ts'

export type FailedCall = { status: number | null; cause: string; type: string | null; message: string | null }

export type HashedThread = { thread: Thread; contentHash: string }

export type StoredThread = HashedThread & { fetchedAt: string }

type SignThatItComesAgain =
  | { isPaid: true }
  | { isRefused: true }
  | { isOutcomeUnknown: true }
  | { wasLongerThanBytes: number }

export type StoredAnswer = CheckedAnswer | (Failure & SignThatItComesAgain)

export type StoredCheck = {
  threadId: string
  finder: string
  contentHash: string
  result: StoredAnswer
  checkedAt: string
}

export type ChosenThreads = { toCheck: Thread[]; known: ThreadResult[] }

const listPerson = ({ name, address, isOwn = false }: Person) => [name, address, isOwn]

export const THREAD_FORMAT_VERSION = 1

export const listHashedText = ({ emails }: Thread): string =>
  JSON.stringify([
    THREAD_FORMAT_VERSION,
    emails.map(({ id, sentAt, from, to, cc, subject, body }) => [
      id,
      sentAt,
      listPerson(from),
      to.map(listPerson),
      cc.map(listPerson),
      subject,
      body,
    ]),
  ])

export const nameStoredFinder = (choice: FinderChoice): string | null =>
  choice.kind === 'claude' ? `${choice.model}@${CLAUDE_INSTRUCTIONS_VERSION}` : null

export const isRefusal = (answer: FinderAnswer): boolean => answer.outcome === 'failed' && answer.isRefused === true

export const mustStore = (answer: FinderAnswer): answer is StoredAnswer =>
  answer.outcome === 'checked' ||
  answer.isPaid === true ||
  answer.isRefused === true ||
  answer.isOutcomeUnknown === true ||
  answer.wasLongerThanBytes !== undefined

const isStillUsed = ({ result, checkedAt }: StoredCheck, now: Date): boolean => {
  if (result.outcome === 'checked') return true
  return 'wasLongerThanBytes' in result
    ? result.wasLongerThanBytes === LONGEST_CONVERSATION_IN_BYTES
    : nameDayOfSpending(new Date(checkedAt)) === nameDayOfSpending(now)
}

export const chooseThreadsToCheck = (
  threads: HashedThread[],
  checks: StoredCheck[],
  finder: string,
  now: Date,
): ChosenThreads => {
  const withKnownAnswer = threads.map(({ thread, contentHash }) => ({
    thread,
    answer: checks.find(
      (check) =>
        check.threadId === thread.id &&
        check.finder === finder &&
        check.contentHash === contentHash &&
        isStillUsed(check, now),
    )?.result,
  }))
  return {
    toCheck: withKnownAnswer.flatMap(({ thread, answer }) => (answer ? [] : [thread])),
    known: withKnownAnswer.flatMap(({ thread, answer }) => (answer ? [{ thread, answer }] : [])),
  }
}

export const sortLikeThreads = (results: ThreadResult[], threads: Thread[]): ThreadResult[] => {
  const positions = new Map(threads.map(({ id }, position) => [id, position]))
  const positionOf = ({ thread }: ThreadResult): number => positions.get(thread.id) ?? threads.length
  return results.toSorted((first, second) => positionOf(first) - positionOf(second))
}

export const describeReusedChecks = (knownCount: number, newCount: number): string =>
  `Checked before and not changed: ${countOf(knownCount, 'thread')}. To check now: ${countOf(newCount, 'thread')}`

export const describeUnsavedChecks = (count: number, reason: string): string =>
  `${countOf(count, 'result')} could not be saved and must be paid again at the next start. ${reason}`

export const THREAD_NOT_CHECKED: Failure = {
  outcome: 'failed',
  reason: 'This conversation could not be checked. Open the page again in some minutes to try once more',
}

export const reportFailedCheck = ({ status, cause }: Pick<FailedCall, 'status' | 'cause'>): string =>
  `A conversation could not be checked (${status ?? cause})`

const storedThreadSchema = z.object({ thread: threadSchema, contentHash: z.string(), fetchedAt: storedTimeSchema })

const describeFailedAnswer = <Sign extends z.ZodRawShape>(sign: Sign) =>
  z.object({ outcome: z.literal('failed'), reason: z.string(), ...sign })

const storedAnswerSchema: z.ZodType<StoredAnswer> = z.union([
  z.object({
    outcome: z.literal('checked'),
    found: z.array(
      z.object({ emailId: z.string(), quote: z.string(), status: z.enum(['open', 'answered', 'unclear']) }),
    ),
  }),
  describeFailedAnswer({ isPaid: z.literal(true) }),
  describeFailedAnswer({ isRefused: z.literal(true) }),
  describeFailedAnswer({ isOutcomeUnknown: z.literal(true) }),
  describeFailedAnswer({ wasLongerThanBytes: z.number() }),
])

const storedCheckSchema = z.object({
  threadId: z.string(),
  finder: z.string(),
  contentHash: z.string(),
  result: storedAnswerSchema,
  checkedAt: storedTimeSchema,
})

export const readThreadRows = (rows: unknown[]): StoredThread[] => readableRows(storedThreadSchema, rows)

export const readCheckRows = (rows: unknown[]): StoredCheck[] => readableRows(storedCheckSchema, rows)

export const findChangedThreads = (threads: HashedThread[], stored: StoredThread[]): HashedThread[] =>
  threads.filter(
    ({ thread, contentHash }) =>
      !stored.some((known) => known.thread.id === thread.id && known.contentHash === contentHash),
  )

export const chooseThreadsToSave = (threads: HashedThread[], storedRows: unknown[]): HashedThread[] =>
  findChangedThreads(threads, readThreadRows(storedRows))
