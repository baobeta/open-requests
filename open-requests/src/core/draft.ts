import { z } from 'zod'

const NEXT_STEPS = ['reply', 'ask', 'person'] as const

export type NextStep = (typeof NEXT_STEPS)[number]

export type Source = { sourceId: string; quote: string }

export type DraftMessage = { to: string; text: string }

export type Draft = {
  requestId: string
  nextStep: NextStep
  messages: DraftMessage[]
  sources: Source[]
  reason: string
}

export type CheckedDraft = { outcome: 'accepted'; draft: Draft } | { outcome: 'refused'; reasons: string[] }

export const draftSchema = z.strictObject({
  requestId: z.string().describe('The id of the open request, exactly as list_open_requests shows it'),
  nextStep: z
    .enum(NEXT_STEPS)
    .describe(
      'reply: the answer is in a project file or in the thread. ask: someone else must give the missing input. person: it needs a decision, a promise or a judgement, or nobody is known who can help',
    ),
  messages: z
    .array(
      z.strictObject({
        to: z.string().describe('One email address and nothing else'),
        text: z.string().describe('The text of the message. Every number and address in it must come from the material'),
      }),
    )
    .describe(
      'reply: one message to the person who asked. ask: one to the person who asked and one to the person who can help. person: none',
    ),
  sources: z
    .array(
      z.strictObject({
        sourceId: z.string().describe('The id of a project file of this project or of an email in this thread'),
        quote: z.string().describe('Words copied exactly from that source'),
      }),
    )
    .describe('Where the facts in the messages come from. A reply needs at least one'),
  reason: z.string().describe('Why this is the next step, in one or two short sentences for the project manager'),
}) satisfies z.ZodType<Draft>
