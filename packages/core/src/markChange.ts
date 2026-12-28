import { z } from 'zod'
import type { Failure } from './commandResult.ts'
import { markSchema, type Mark } from './marks.ts'
import { readRows, storedTimeSchema } from './storedRows.ts'

export type SavedMark = { mark: Mark | null; version: number; changedAt: string }

export type SavedMarks = Record<string, SavedMark>

export type MarkChange = { questionId: string; mark: Mark | null; seenVersion: number; changedAt: string }

export type MarkOutcome = { outcome: 'saved' | 'conflict'; saved: SavedMark }

export type MarkColumns = { kind: string; waitingOn: string | null }

const KIND_WITHOUT_MARK = 'open'

export const NEVER_MARKED: SavedMark = { mark: null, version: 0, changedAt: new Date(0).toISOString() }

export const decideMarkChange = (saved: SavedMark, { mark, seenVersion, changedAt }: MarkChange): MarkOutcome =>
  seenVersion === saved.version
    ? { outcome: 'saved', saved: { mark, version: saved.version + 1, changedAt } }
    : { outcome: 'conflict', saved }

const describeWhatOthersDid = (mark: Mark | null): string => {
  switch (mark?.kind) {
    case undefined:
      return 'put this back on the open list'
    case 'answered':
      return 'marked this as answered'
    case 'waiting':
      return `marked this as waiting on ${mark.on}`
    case 'not-a-question':
      return 'marked this as not a question'
    case 'no-reply-needed':
      return 'marked this as no reply needed'
  }
}

export const describeChangeOfOthers = (mark: Mark | null): string => `Somebody else ${describeWhatOthersDid(mark)}`

export const describeMarkConflict = ({ mark }: SavedMark): string => `${describeChangeOfOthers(mark)} before you`

export const completeChange = (change: MarkChange): { outcome: 'complete'; change: MarkChange } | Failure => {
  const mark = markSchema.nullable().safeParse(change.mark)
  return mark.success
    ? { outcome: 'complete', change: { ...change, mark: mark.data } }
    : { outcome: 'failed', reason: 'The mark was not saved, because it is not complete or not known' }
}

export const writeMarkColumns = (mark: Mark | null): MarkColumns => ({
  kind: mark?.kind ?? KIND_WITHOUT_MARK,
  waitingOn: mark?.kind === 'waiting' ? mark.on : null,
})

const markColumnsSchema = z
  .object({ kind: z.string(), waitingOn: z.string().nullable() })
  .transform(({ kind, waitingOn }): unknown => (kind === KIND_WITHOUT_MARK ? null : { kind, on: waitingOn }))
  .pipe(markSchema.nullable())

const markRowSchema = z.object({
  questionId: z.string(),
  mark: markColumnsSchema,
  version: z.number(),
  changedAt: storedTimeSchema,
})

export type MarkRow = MarkColumns & { questionId: string; version: number; changedAt: Date }

const joinColumns = ({ kind, waitingOn, ...row }: MarkRow) => ({ ...row, mark: { kind, waitingOn } })

export const readMarkRows = (rows: MarkRow[]): { outcome: 'read'; marks: SavedMarks } | Failure => {
  const read = readRows('mark', markRowSchema, rows.map(joinColumns))
  return read.outcome === 'failed'
    ? read
    : { outcome: 'read', marks: Object.fromEntries(read.rows.map(({ questionId, ...saved }) => [questionId, saved])) }
}
