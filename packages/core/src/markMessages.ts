import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { parseJson } from './json.ts'
import type { MarkChange, MarkOutcome, SavedMark, SavedMarks } from './markChange.ts'
import { markSchema } from './marks.ts'

export type MarkWish = Omit<MarkChange, 'changedAt'>

export type LoadedMarks = { outcome: 'read'; marks: SavedMarks } | Failure

const NO_ANSWER: Failure = {
  outcome: 'failed',
  reason: 'The server did not answer. Make sure that vp run start is still running',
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

export const readMarkAnswer = (text: string): MarkOutcome | Failure =>
  markAnswerSchema.safeParse(parseJson(text)).data ?? NO_ANSWER

export const readLoadedMarks = (text: string): LoadedMarks =>
  loadedMarksSchema.safeParse(parseJson(text)).data ?? NO_ANSWER
