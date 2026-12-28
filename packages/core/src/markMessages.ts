import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { parseJson } from './json.ts'
import { isFaultOfTheRequest, NOT_FOUND, TOO_MANY_REQUESTS } from './localServer.ts'
import type { MarkChange, MarkOutcome, SavedMark, SavedMarks } from './markChange.ts'
import { markSchema } from './marks.ts'
import { TRY_AGAIN_OR_TELL } from './wording.ts'

export type MarkWish = Omit<MarkChange, 'changedAt'>

export type LoadedMarks = { outcome: 'read'; marks: SavedMarks } | Failure

export type MarkRefusal = { outcome: 'refused'; reason: string }

export type MarkAnswer = MarkOutcome | MarkRefusal | Failure

export type ServerAnswer = { status: number | null; text: string | null }

const SERVER_DID_NOT_ANSWER = 'The server did not answer'
const DOES_NOT_FIT =
  'The page and the server do not fit together. Stop vp run start, start it again and load the page again'
const DOES_NOT_FIT_AFTER_SIGN_IN =
  'The page and the server do not fit together. Load the page again. If this stays, tell the person who runs this tool'
const QUESTION_IS_GONE = 'This question is not in the list of the server any more. Load the page again'

const TOO_LONG = 'This question is too long to be saved'
const OTHER_ADDRESS = 'The server refused this page, because it was opened with another address'
const NOT_DONE = 'The server could not do this'

type Reasons = Partial<Record<number, string>> & { noAnswer: string }

const buildReasons = (doesNotFit: string, others: Pick<Reasons, 403 | 500 | 'noAnswer'>): Reasons => ({
  400: doesNotFit,
  404: doesNotFit,
  405: doesNotFit,
  413: TOO_LONG,
  415: doesNotFit,
  [TOO_MANY_REQUESTS.status]: TOO_MANY_REQUESTS.text,
  ...others,
})

const REASONS_WITHOUT_SIGN_IN = buildReasons(DOES_NOT_FIT, {
  403: `${OTHER_ADDRESS}. Open the address that the terminal prints`,
  500: `${NOT_DONE}. The terminal shows the reason`,
  noAnswer: `${SERVER_DID_NOT_ANSWER}. Make sure that vp run start is still running`,
})

const REASONS_AFTER_SIGN_IN = buildReasons(DOES_NOT_FIT_AFTER_SIGN_IN, {
  403: `${OTHER_ADDRESS}. Ask the person who runs this tool for the right one`,
  500: `${NOT_DONE}. ${TRY_AGAIN_OR_TELL}`,
  noAnswer: `${SERVER_DID_NOT_ANSWER}. ${TRY_AGAIN_OR_TELL}`,
})

const describeMissingAnswer = ({ status }: ServerAnswer, isSignedIn: boolean): string => {
  const reasons = isSignedIn ? REASONS_AFTER_SIGN_IN : REASONS_WITHOUT_SIGN_IN
  return reasons[status ?? 0] ?? reasons.noAnswer
}

const versionSchema = z.int().nonnegative()

const newMarkSchema = z.object({ questionId: z.string(), mark: markSchema, seenVersion: versionSchema })

const putBackSchema = z
  .object({ questionId: z.string(), seenVersion: versionSchema })
  .transform((wish) => ({ ...wish, mark: null }))

const savedMarkSchema: z.ZodType<SavedMark> = z.object({
  mark: markSchema.nullable(),
  version: versionSchema,
  changedAt: z.string(),
})

const failureSchema: z.ZodType<Failure> = z.object({ outcome: z.literal('failed'), reason: z.string() })

const markAnswerSchema: z.ZodType<MarkOutcome | Failure> = z.union([
  z.object({ outcome: z.enum(['saved', 'conflict']), saved: savedMarkSchema }),
  failureSchema,
])

const loadedMarksSchema: z.ZodType<LoadedMarks> = z.union([
  z.object({ outcome: z.literal('read'), marks: z.record(z.string(), savedMarkSchema) }),
  failureSchema,
])

export const writeMarkWish = ({ mark, ...wish }: MarkWish): { method: 'PUT' | 'DELETE'; body: string } => {
  const question = { ...wish, questionId: wish.questionId.toWellFormed() }
  return mark
    ? { method: 'PUT', body: JSON.stringify({ ...question, mark }) }
    : { method: 'DELETE', body: JSON.stringify(question) }
}

export const readMarkWish = (method: string, body: string): MarkWish | null =>
  (method === 'DELETE' ? putBackSchema : newMarkSchema).safeParse(parseJson(body)).data ?? null

export const readMarkAnswer = (answer: ServerAnswer, isSignedIn: boolean): MarkAnswer => {
  if (answer.status === NOT_FOUND.status) return { outcome: 'refused', reason: QUESTION_IS_GONE }
  const reason = describeMissingAnswer(answer, isSignedIn)
  if (answer.status !== TOO_MANY_REQUESTS.status && isFaultOfTheRequest(answer.status))
    return { outcome: 'refused', reason }
  return markAnswerSchema.safeParse(parseJson(answer.text ?? '')).data ?? { outcome: 'failed', reason }
}

export const readLoadedMarks = (answer: ServerAnswer, isSignedIn: boolean): LoadedMarks =>
  loadedMarksSchema.safeParse(parseJson(answer.text ?? '')).data ?? {
    outcome: 'failed',
    reason: describeMissingAnswer(answer, isSignedIn),
  }
