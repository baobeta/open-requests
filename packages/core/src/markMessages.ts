import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { parseJson } from './json.ts'
import { MARKS_PATH } from './localServer.ts'
import type { MarkChange, MarkOutcome, SavedMark, SavedMarks } from './markChange.ts'
import { markSchema } from './marks.ts'

export type MarkWish = Pick<MarkChange, 'mark' | 'seenVersion'>

export type LoadedMarks = { outcome: 'read'; marks: SavedMarks } | Failure

const NO_ANSWER: Failure = {
  outcome: 'failed',
  reason: 'The server did not answer. Make sure that vp run start is still running',
}

const versionSchema = z.int().nonnegative()

const newMarkSchema = z.object({ mark: markSchema, seenVersion: versionSchema })

const putBackSchema = z.object({ seenVersion: versionSchema }).transform((wish) => ({ ...wish, mark: null }))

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

export const buildMarkPath = (questionId: string): string =>
  `${MARKS_PATH}/${encodeURIComponent(questionId.toWellFormed())}`

export const writeMarkWish = ({ mark, seenVersion }: MarkWish): { method: 'PUT' | 'DELETE'; body: string } =>
  mark
    ? { method: 'PUT', body: JSON.stringify({ mark, seenVersion }) }
    : { method: 'DELETE', body: JSON.stringify({ seenVersion }) }

export const readMarkWish = (method: string, body: string): MarkWish | null =>
  (method === 'DELETE' ? putBackSchema : newMarkSchema).safeParse(parseJson(body)).data ?? null

export const readMarkAnswer = (text: string): MarkOutcome | Failure =>
  markAnswerSchema.safeParse(parseJson(text)).data ?? NO_ANSWER

export const readLoadedMarks = (text: string): LoadedMarks =>
  loadedMarksSchema.safeParse(parseJson(text)).data ?? NO_ANSWER
