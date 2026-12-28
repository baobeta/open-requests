import { z } from 'zod'
import type { AgentCase } from './agentScore.ts'
import { INVENTED_FIRM_DOMAIN } from './case.ts'
import { markColleagues } from './colleagues.ts'
import { NEXT_STEPS } from './draft.ts'
import { buildList } from './list.ts'
import type { RequestMaterial } from './requestTools.ts'
import { ROLES } from './roles.ts'

export type AgentTest = RequestMaterial & { cases: AgentCase[] }

const personSchema = z.object({ name: z.string(), address: z.string() })
const spellingsSchema = z.tuple([z.string()], z.string())

const materialSchema = z.object({
  projects: z.array(z.object({ name: z.string(), words: z.array(z.string()) })),
  roles: z.array(z.object({ address: z.string(), role: z.enum(ROLES) })),
  files: z.array(
    z.object({ id: z.string(), project: z.string(), title: z.string(), updatedAt: z.string(), text: z.string() }),
  ),
  contacts: z.array(z.object({ project: z.string(), name: z.string(), address: z.string(), provides: z.string() })),
  threads: z.array(
    z.object({
      id: z.string(),
      emails: z.array(
        z.object({
          id: z.string(),
          sentAt: z.string(),
          from: personSchema,
          to: z.array(personSchema),
          cc: z.array(personSchema),
          subject: z.string(),
          body: z.string(),
        }),
      ),
    }),
  ),
  requests: z.array(z.object({ threadId: z.string(), emailId: z.string(), quote: z.string() })),
})

const answersSchema = z.object({
  answers: z.array(
    z.object({
      threadId: z.string(),
      nextStep: z.enum(NEXT_STEPS),
      addressToAsk: z.string().nullable(),
      answerTo: z.string().nullable().default(null),
      mustMention: z.array(spellingsSchema),
      mustNotMention: z.array(spellingsSchema),
    }),
  ),
})

export const readAgentTest = (materialText: string, answersText: string, today: Date): AgentTest => {
  const { projects, roles, files, contacts, requests, ...material } = materialSchema.parse(JSON.parse(materialText))
  const threads = markColleagues(material.threads, INVENTED_FIRM_DOMAIN)
  const { answers } = answersSchema.parse(JSON.parse(answersText))
  const { items } = buildList(
    threads.map((thread) => ({
      thread,
      answer: {
        outcome: 'checked',
        found: requests
          .filter(({ threadId }) => threadId === thread.id)
          .map(({ emailId, quote }) => ({ emailId, quote, status: 'open' })),
      },
    })),
    projects.map(({ name, words }) => ({ name, otherNames: words })),
    today,
  )
  const cases = answers.map(({ threadId, nextStep, mustMention, mustNotMention, ...addresses }): AgentCase => {
    const request = items.find((item) => item.threadId === threadId)
    if (!request) throw new Error(`${threadId} has an answer but no request`)
    return {
      requestId: request.id,
      expectedNextStep: nextStep,
      ...addresses,
      mustMention,
      mustNotMention,
      falseAnswers: [],
    }
  })
  return { items, threads, files, contacts, roles, cases }
}

export const joinAgentTests = (tests: AgentTest[]): AgentTest => ({
  items: tests.flatMap(({ items }) => items),
  threads: tests.flatMap(({ threads }) => threads),
  files: tests.flatMap(({ files }) => files),
  contacts: tests.flatMap(({ contacts }) => contacts),
  roles: tests.flatMap(({ roles }) => roles),
  cases: tests.flatMap(({ cases }) => cases),
})
