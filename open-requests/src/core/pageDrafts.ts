import { z } from 'zod'
import { findPersonWhoAsked, NEXT_STEPS, type Draft, type DraftMessage, type NextStep, type Source } from './draft.ts'
import { parseJson } from './json.ts'
import type { Person } from './mail.ts'
import { contactsOf, filesOf } from './projectFiles.ts'
import { findDraftContext, type RequestMaterial } from './requestTools.ts'
import type { SavedDrafts } from './savedDrafts.ts'

export type PageDraftMessage = { name: string; address: string; hasAsked: boolean; text: string }

export type PageDraftSource = { title: string; day: string | null; quote: string }

export type PageDraft = {
  requestId: string
  nextStep: NextStep
  messages: PageDraftMessage[]
  sources: PageDraftSource[]
  reason: string
}

export type PageDrafts = { outcome: 'read'; drafts: PageDraft[] } | { outcome: 'broken'; reason: string }

export const NO_DRAFTS: PageDrafts = { outcome: 'read', drafts: [] }

const pageDraftSchema = z.object({
  requestId: z.string(),
  nextStep: z.enum(NEXT_STEPS),
  messages: z.array(z.object({ name: z.string(), address: z.string(), hasAsked: z.boolean(), text: z.string() })),
  sources: z.array(z.object({ title: z.string(), day: z.string().nullable(), quote: z.string() })),
  reason: z.string(),
})

const pageDraftsSchema: z.ZodType<PageDrafts> = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('read'), drafts: z.array(pageDraftSchema) }),
  z.object({ outcome: z.literal('broken'), reason: z.string() }),
])

type KnownSource = { id: string; title: string; day: string }

const nameReceiver = ({ to, text }: DraftMessage, people: Person[], asker: Person | undefined): PageDraftMessage => {
  const isReceiver = ({ address }: Person): boolean => address.toLowerCase() === to.toLowerCase()
  const { name, address } = people.find(isReceiver) ?? { name: to, address: to }
  return { name, address, hasAsked: asker !== undefined && isReceiver(asker), text }
}

const nameSource = ({ sourceId, quote }: Source, knownSources: KnownSource[]): PageDraftSource => {
  const source = knownSources.find(({ id }) => id === sourceId)
  return source
    ? { title: source.title, day: source.day, quote }
    : { title: `Source not found: ${sourceId}`, day: null, quote }
}

const buildPageDraft = (draft: Draft, material: RequestMaterial): PageDraft[] => {
  const { request, thread } = findDraftContext(material, draft.requestId)
  if (!request) return []
  const emails = thread?.emails ?? []
  const people = [
    ...contactsOf(material.contacts, request.project),
    ...emails.flatMap(({ from, to, cc }) => [from, ...to, ...cc]),
  ]
  const knownSources = [
    ...emails.map(({ id, from, sentAt }) => ({ id, title: `Email from ${from.name}`, day: sentAt })),
    ...filesOf(material.files, request.project).map(({ id, title, updatedAt }) => ({ id, title, day: updatedAt })),
  ]
  const asker = findPersonWhoAsked(request, thread)
  return [
    {
      requestId: draft.requestId,
      nextStep: draft.nextStep,
      messages: draft.messages.map((message) => nameReceiver(message, people, asker)),
      sources: draft.sources.map((source) => nameSource(source, knownSources)),
      reason: draft.reason,
    },
  ]
}

export const buildPageDrafts = (saved: SavedDrafts, material: RequestMaterial): PageDrafts =>
  saved.outcome === 'broken'
    ? saved
    : { outcome: 'read', drafts: saved.drafts.flatMap((draft) => buildPageDraft(draft, material)) }

export const readPageDrafts = (text: string): PageDrafts =>
  pageDraftsSchema.safeParse(parseJson(text)).data ?? {
    outcome: 'broken',
    reason: 'The server did not send a list of drafts',
  }
