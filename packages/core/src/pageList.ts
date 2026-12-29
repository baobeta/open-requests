import { z } from 'zod'
import { describeFinder, type FinderChoice, type FinderDescription } from './finder.ts'
import { parseJson } from './json.ts'
import { buildList, entriesOf, type OpenList, type Project } from './list.ts'
import type { Thread } from './mail.ts'
import type { ThreadResult } from './questions.ts'

export type OwnMail = {
  label: string
  fetchedAt: string | null
  leftOutCount: number
  withoutTextCount: number
  keepEmailsDays: number
}

export type PageList = OpenList & {
  finder: FinderDescription
  mailboxName: string
  ownMail?: OwnMail | undefined
  checkedAt: string
  threadCount: number
  threads: Thread[]
}

const personSchema = z.object({
  name: z.string(),
  address: z.string(),
  isOwn: z.boolean().optional(),
  isColleague: z.boolean().optional(),
})

const emailSchema = z.object({
  id: z.string(),
  sentAt: z.string(),
  from: personSchema,
  to: z.array(personSchema),
  cc: z.array(personSchema),
  subject: z.string(),
  body: z.string(),
})

export const threadSchema: z.ZodType<Thread> = z.object({ id: z.string(), emails: z.array(emailSchema) })

const pageListSchema: z.ZodType<PageList> = z.object({
  finder: z.object({ name: z.string(), note: z.string() }),
  mailboxName: z.string(),
  ownMail: z
    .object({
      label: z.string(),
      fetchedAt: z.string().nullable(),
      leftOutCount: z.number(),
      withoutTextCount: z.number(),
      keepEmailsDays: z.number(),
    })
    .optional(),
  checkedAt: z.string(),
  threadCount: z.number(),
  items: z.array(
    z.object({
      id: z.string(),
      threadId: z.string(),
      emailId: z.string(),
      project: z.string(),
      askedBy: z.string(),
      quote: z.string(),
      daysWaiting: z.number(),
      needsPersonToCheck: z.boolean(),
      isConfirmed: z.boolean(),
    }),
  ),
  notChecked: z.array(z.object({ id: z.string(), threadId: z.string(), subject: z.string(), reason: z.string() })),
  threads: z.array(threadSchema),
})

export type ListSettings = {
  finder: FinderChoice
  mailboxName: string
  ownMail?: OwnMail | undefined
  projects: Project[]
  now: Date
}

export const buildPageList = (
  results: ThreadResult[],
  { finder, mailboxName, ownMail, projects, now }: ListSettings,
): PageList => {
  const { items, notChecked } = buildList(results, projects, now)
  const shownThreadIds = new Set([...items, ...notChecked].map(({ threadId }) => threadId))
  return {
    finder: describeFinder(finder),
    mailboxName,
    ownMail,
    checkedAt: now.toISOString(),
    threadCount: results.length,
    items,
    notChecked,
    threads: results.map(({ thread }) => thread).filter(({ id }) => shownThreadIds.has(id)),
  }
}

export const readPageList = (text: string): PageList | null => pageListSchema.safeParse(parseJson(text)).data ?? null

export const hasQuestion = (list: PageList, questionId: string): boolean =>
  entriesOf(list).some(({ id }) => id.toWellFormed() === questionId)
