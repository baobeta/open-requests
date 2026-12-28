import { z } from 'zod'
import { isSameAddress } from './addresses.ts'
import { findPeopleNamedBy, isAnswerFor, type Wish } from './answerReceiver.ts'
import {
  findPersonWhoAsked,
  findWishBehind,
  NEXT_STEPS,
  type Draft,
  type DraftMessage,
  type NextStep,
  type Source,
} from './draft.ts'
import type { MarkedText } from './highlight.ts'
import { parseJson } from './json.ts'
import type { Person } from './mail.ts'
import { findPassages } from './passage.ts'
import { contactsOf, filesOf } from './projectFiles.ts'
import { findDraftContext, type RequestMaterial } from './requestTools.ts'
import { describeBrokenDrafts, type SavedDrafts } from './savedDrafts.ts'

export type PageDraftMessage = Person & {
  copyTo: Person | null
  wish: Wish | null
  isAnswer: boolean
  text: string
}

export type PageDraftSource = { title: string; day: string | null; passages: MarkedText[] }

export type PageDraft = {
  requestId: string
  nextStep: NextStep
  messages: PageDraftMessage[]
  sources: PageDraftSource[]
  reason: string
}

export type PageDrafts =
  | { outcome: 'read'; drafts: PageDraft[]; unlistedCount: number }
  | { outcome: 'broken'; reason: string }

export const NO_DRAFTS: PageDrafts = { outcome: 'read', drafts: [], unlistedCount: 0 }

const markedTextSchema = z.object({ before: z.string(), question: z.string(), after: z.string() })

const personSchema = z.object({ name: z.string(), address: z.string() })

const messageSchema = personSchema.extend({
  copyTo: personSchema.nullable(),
  wish: z.object({ words: z.string(), laterWords: z.array(z.string()) }).nullable(),
  isAnswer: z.boolean(),
  text: z.string(),
})

const pageDraftSchema = z.object({
  requestId: z.string(),
  nextStep: z.enum(NEXT_STEPS),
  messages: z.array(messageSchema),
  sources: z.array(z.object({ title: z.string(), day: z.string().nullable(), passages: z.array(markedTextSchema) })),
  reason: z.string(),
})

const pageDraftsSchema: z.ZodType<PageDrafts> = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('read'), drafts: z.array(pageDraftSchema), unlistedCount: z.number() }),
  z.object({ outcome: z.literal('broken'), reason: z.string() }),
])

type KnownSource = { id: string; title: string; day: string; texts: string[] }

const findPerson = (written: string, people: Person[]): Person => {
  const { name, address } = people.find((person) => isSameAddress(person.address, written)) ?? { name: written, address: written }
  return { name, address }
}

const nameReceiver = (
  message: DraftMessage,
  people: Person[],
  asker: Person | undefined,
  wish: Wish | null,
): PageDraftMessage => ({
  ...findPerson(message.to, people),
  copyTo: message.copyTo === null ? null : findPerson(message.copyTo, people),
  wish,
  isAnswer: asker !== undefined && isAnswerFor(message, asker.address),
  text: message.text,
})

const nameSource = ({ sourceId, quote }: Source, knownSources: KnownSource[]): PageDraftSource => {
  const onlyQuote: MarkedText[] = [{ before: '', question: quote, after: '' }]
  const source = knownSources.find(({ id }) => id === sourceId)
  if (!source) return { title: `Source not found: ${sourceId}`, day: null, passages: onlyQuote }
  const passages = source.texts.map((text) => findPassages(text, quote)).find(({ length }) => length > 0)
  return passages
    ? { title: source.title, day: source.day, passages }
    : { title: `No longer in this source: ${source.title}`, day: source.day, passages: onlyQuote }
}

const buildPageDraft = (draft: Draft, material: RequestMaterial): PageDraft[] => {
  const context = findDraftContext(material, draft.requestId)
  const { request, thread } = context
  if (!request) return []
  const emails = thread?.emails ?? []
  const asker = findPersonWhoAsked(request, thread)
  const people = [
    ...contactsOf(material.contacts, request.project),
    ...emails.flatMap(({ from, to, cc }) => [from, ...to, ...cc]),
    ...(asker ? findPeopleNamedBy(asker, emails) : []),
  ]
  const knownSources = [
    ...emails.map(({ id, from, sentAt, subject, body }) => ({
      id,
      title: `Email from ${from.name}`,
      day: sentAt,
      texts: [body, subject],
    })),
    ...filesOf(material.files, request.project).map(({ id, title, updatedAt, text }) => ({
      id,
      title,
      day: updatedAt,
      texts: [text, title],
    })),
  ]
  return [
    {
      requestId: draft.requestId,
      nextStep: draft.nextStep,
      messages: draft.messages.map((message) =>
        nameReceiver(message, people, asker, findWishBehind(message, draft.sources, context)),
      ),
      sources: draft.sources.map((source) => nameSource(source, knownSources)),
      reason: draft.reason,
    },
  ]
}

export const buildPageDrafts = (saved: SavedDrafts, material: RequestMaterial): PageDrafts => {
  if (saved.outcome === 'broken') return { outcome: 'broken', reason: describeBrokenDrafts(saved.reason) }
  const drafts = saved.drafts.flatMap((draft) => buildPageDraft(draft, material))
  return { outcome: 'read', drafts, unlistedCount: saved.drafts.length - drafts.length }
}

export const readPageDrafts = (text: string): PageDrafts =>
  pageDraftsSchema.safeParse(parseJson(text)).data ?? {
    outcome: 'broken',
    reason: 'The server did not send a list of drafts. Make sure that npm start is still running, then reload this page',
  }
