import { z } from 'zod'
import { parseJson } from './json.ts'

export const LONGEST_PERSON_NAME = 80

export const markSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('answered') }),
  z.object({ kind: z.literal('waiting'), on: z.string().trim().min(1).max(LONGEST_PERSON_NAME) }),
  z.object({ kind: z.literal('not-a-question') }),
  z.object({ kind: z.literal('no-reply-needed') }),
])

const savedEntriesSchema = z.record(z.string(), z.unknown())

export type Mark = z.infer<typeof markSchema>

export type Marks = Record<string, Mark>

export const readMarks = (savedText: string | null): Marks => {
  const saved = savedEntriesSchema.safeParse(parseJson(savedText ?? ''))
  return Object.fromEntries(
    Object.entries(saved.data ?? {}).flatMap(([itemId, value]) => {
      const mark = markSchema.safeParse(value)
      return mark.success ? [[itemId, mark.data]] : []
    }),
  )
}

export const writeMarks = (marks: Marks): string => JSON.stringify(marks)

export const changeMark = (marks: Marks, itemId: string, mark: Mark | null): Marks => {
  const otherMarks = Object.fromEntries(Object.entries(marks).filter(([id]) => id !== itemId))
  return mark ? { ...otherMarks, [itemId]: mark } : otherMarks
}

const nameIn = (mark: Mark | null): string | null => (mark?.kind === 'waiting' ? mark.on : null)

export const isSameMark = (first: Mark | null, second: Mark | null): boolean =>
  first?.kind === second?.kind && nameIn(first) === nameIn(second)

export const describeMark = (mark: Mark): string => {
  switch (mark.kind) {
    case 'answered':
      return 'Answered'
    case 'waiting':
      return `Waiting on ${mark.on}`
    case 'not-a-question':
      return 'Not a question'
    case 'no-reply-needed':
      return 'No reply needed'
  }
}

export const readPersonName = (text: string): string | null =>
  text.replace(/\s+/g, ' ').trim().slice(0, LONGEST_PERSON_NAME).trim() || null
