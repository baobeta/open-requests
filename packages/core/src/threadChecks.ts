import { z } from 'zod'
import { nameDayOfSpending } from './aiSpending.ts'
import { CLAUDE_INSTRUCTIONS_VERSION } from './claudePrompt.ts'
import type { Failure } from './commandResult.ts'
import type { FinderChoice } from './finder.ts'
import type { Person, Thread } from './mail.ts'
import { threadSchema } from './pageList.ts'
import type { FinderAnswer, ThreadResult } from './questions.ts'
import { readableRows, storedTimeSchema } from './storedRows.ts'
import { countOf } from './wording.ts'

export type HashedThread = { thread: Thread; contentHash: string }

export type StoredThread = HashedThread & { fetchedAt: string }

export type PaidAnswer =
  | Extract<FinderAnswer, { outcome: 'checked' }>
  | (Extract<FinderAnswer, { outcome: 'failed' }> & { isPaid: true })

export type StoredCheck = {
  threadId: string
  finder: string
  contentHash: string
  result: PaidAnswer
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

export const isPaidAnswer = (answer: FinderAnswer): answer is PaidAnswer =>
  answer.outcome === 'checked' || answer.isPaid === true

const isStillUsed = ({ result, checkedAt }: StoredCheck, now: Date): boolean =>
  result.outcome === 'checked' || nameDayOfSpending(new Date(checkedAt)) === nameDayOfSpending(now)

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

export const reportFailedCheck = (cause: string): string => `A conversation could not be checked (${cause})`

const storedThreadSchema = z.object({ thread: threadSchema, contentHash: z.string(), fetchedAt: storedTimeSchema })

const paidAnswerSchema: z.ZodType<PaidAnswer> = z.discriminatedUnion('outcome', [
  z.object({
    outcome: z.literal('checked'),
    found: z.array(
      z.object({ emailId: z.string(), quote: z.string(), status: z.enum(['open', 'answered', 'unclear']) }),
    ),
  }),
  z.object({ outcome: z.literal('failed'), reason: z.string(), isPaid: z.literal(true) }),
])

const storedCheckSchema = z.object({
  threadId: z.string(),
  finder: z.string(),
  contentHash: z.string(),
  result: paidAnswerSchema,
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
