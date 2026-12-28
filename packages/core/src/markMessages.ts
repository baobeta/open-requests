import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { parseJson } from './json.ts'
import { isFaultOfTheRequest, NOT_FOUND } from './localServer.ts'
import type { MarkChange, MarkOutcome, SavedMark, SavedMarks } from './markChange.ts'
import { markSchema } from './marks.ts'

export type MarkWish = Omit<MarkChange, 'changedAt'>

export type LoadedMarks = { outcome: 'read'; marks: SavedMarks } | Failure

export type MarkRefusal = { outcome: 'refused'; reason: string }

export type MarkAnswer = MarkOutcome | MarkRefusal | Failure

export type ServerAnswer = { status: number | null; text: string | null }

const NO_ANSWER = 'The server did not answer. Make sure that vp run start is still running'
const DOES_NOT_FIT =
  'The page and the server do not fit together. Stop vp run start, start it again and load the page again'
const QUESTION_IS_GONE = 'This question is not in the list of the server any more. Load the page again'

const REASONS_OF_REFUSALS: Partial<Record<number, string>> = {
  400: DOES_NOT_FIT,
  403: 'The server refused this page, because it was opened with another address. Open the address that the terminal prints',
  404: DOES_NOT_FIT,
  405: DOES_NOT_FIT,
  413: 'This question is too long to be saved',
  415: DOES_NOT_FIT,
  500: 'The server could not do this. The terminal shows the reason',
}

const describeMissingAnswer = ({ status }: ServerAnswer): string => REASONS_OF_REFUSALS[status ?? 0] ?? NO_ANSWER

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

export const readMarkAnswer = (answer: ServerAnswer): MarkAnswer => {
  if (answer.status === NOT_FOUND.status) return { outcome: 'refused', reason: QUESTION_IS_GONE }
  const reason = describeMissingAnswer(answer)
  if (isFaultOfTheRequest(answer.status)) return { outcome: 'refused', reason }
  return markAnswerSchema.safeParse(parseJson(answer.text ?? '')).data ?? { outcome: 'failed', reason }
}

export const readLoadedMarks = (answer: ServerAnswer): LoadedMarks =>
  loadedMarksSchema.safeParse(parseJson(answer.text ?? '')).data ?? {
    outcome: 'failed',
    reason: describeMissingAnswer(answer),
  }
