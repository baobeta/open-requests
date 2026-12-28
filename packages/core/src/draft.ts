import { z } from 'zod'
import { findUnknownAddresses, isSameAddress, withoutAddresses } from './addresses.ts'
import {
  checkAnswerReceiver,
  findPeopleNamedBy,
  findQuotedWish,
  isAnswerFor,
  type AnswerMaterial,
  type Wish,
} from './answerReceiver.ts'
import { checkAskMessages } from './askRules.ts'
import type { ListItem } from './list.ts'
import { isOutside, type Email, type Person, type Thread } from './mail.ts'
import { checkMessageLanguages } from './messageLanguage.ts'
import { findUnknownFacts } from './numbers.ts'
import { contactsOf, filesOf, type Contact, type ProjectFile } from './projectFiles.ts'
import { isQuotedIn } from './quotes.ts'
import type { PersonRole } from './roles.ts'
import { wordsIn } from './words.ts'

export const NEXT_STEPS = ['reply', 'ask', 'person'] as const

export type NextStep = (typeof NEXT_STEPS)[number]

export type Source = { sourceId: string; quote: string }

export type DraftMessage = { to: string; copyTo: string | null; text: string }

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
        copyTo: z
          .string()
          .nullable()
          .default(null)
          .describe(
            'Normally null. Only when the person who asked wants somebody else to get the answer: the email address of the person who asked, and in to the address of that other person',
          ),
        text: z
          .string()
          .describe(
            'The text of the message. Every number, date, period and address in it must come from the material',
          ),
      }),
    )
    .describe(
      'reply: one answer message. ask: one answer message without any date, deadline or promised time, and one message to the person who can help. person: none. The answer message goes to the person who asked, or to somebody whom this person names in their own email as the one who should get the answer',
    ),
  sources: z
    .array(
      z.strictObject({
        sourceId: z.string().describe('The id of a project file of this project or of an email in this thread'),
        quote: z.string().describe('Words copied exactly from that source'),
      }),
    )
    .describe(
      'Where the facts in the messages come from. A reply needs at least one. When the answer goes to somebody else, one more source quotes the email in which the person who asked names that person',
    ),
  reason: z.string().describe('Why this is the next step, in one or two short sentences for the project manager'),
}) satisfies z.ZodType<Draft>

export type DraftContext = {
  request: ListItem | undefined
  thread: Thread | undefined
  files: ProjectFile[]
  contacts: Contact[]
  roles: PersonRole[]
}

type Material = { id: string; quotableTexts: string[]; day: string }

type KnownMaterial = {
  answer: AnswerMaterial | null
  helperAddresses: string[]
  colleagues: Person[]
  names: string[]
  roles: PersonRole[]
  threadMaterial: Material[]
  sources: Material[]
  project: string
}

export const LENGTH_OF_DAY = 'YYYY-MM-DD'.length

const materialOfEmail = ({ id, subject, body, sentAt }: Email): Material => ({
  id,
  quotableTexts: [subject, body],
  day: sentAt.slice(0, LENGTH_OF_DAY),
})

const materialOfFile = ({ id, title, text, updatedAt }: ProjectFile): Material => ({
  id,
  quotableTexts: [title, text],
  day: updatedAt.slice(0, LENGTH_OF_DAY),
})

export const findPersonWhoAsked = (request: ListItem, thread: Thread | undefined): Person | undefined => {
  const sender = thread?.emails.find(({ id }) => id === request.emailId)?.from
  return sender && isOutside(sender) ? sender : undefined
}

const findPeopleOfRequest = ({ project }: ListItem, { thread, contacts }: DraftContext): Person[] => [
  ...contactsOf(contacts, project),
  ...(thread?.emails ?? []).flatMap(({ from, to, cc }) => [from, ...to, ...cc]),
]

const collectAnswerMaterial = (request: ListItem, context: DraftContext, sources: Source[]): AnswerMaterial | null => {
  const asker = findPersonWhoAsked(request, context.thread)
  return asker
    ? { asker, emails: context.thread?.emails ?? [], peopleOfRequest: findPeopleOfRequest(request, context), sources }
    : null
}

export const findWishBehind = (message: DraftMessage, sources: Source[], context: DraftContext): Wish | null => {
  const material = context.request ? collectAnswerMaterial(context.request, context, sources) : null
  return material ? findQuotedWish(message, material) : null
}

const findNamedReceivers = (messages: DraftMessage[], { asker, emails }: AnswerMaterial): Person[] =>
  findPeopleNamedBy(asker, emails).filter(({ address }) => messages.some(({ to }) => isSameAddress(to, address)))

const collectMaterial = (request: ListItem, context: DraftContext, { messages, sources }: Draft): KnownMaterial => {
  const emails = context.thread?.emails ?? []
  const threadMaterial = emails.map(materialOfEmail)
  const people = findPeopleOfRequest(request, context)
  const answer = collectAnswerMaterial(request, context, sources)
  const namedReceivers = answer ? findNamedReceivers(messages, answer) : []
  return {
    answer,
    helperAddresses: people.map(({ address }) => address),
    colleagues: people.filter(({ isColleague }) => isColleague),
    names: [request.project, ...[...people, ...namedReceivers].map(({ name }) => name)],
    roles: context.roles,
    threadMaterial,
    sources: [...threadMaterial, ...filesOf(context.files, request.project).map(materialOfFile)],
    project: request.project,
  }
}

const MESSAGES_FOR_STEP: Record<NextStep, { count: number; rule: string }> = {
  reply: { count: 1, rule: 'The next step reply needs exactly one message, the answer' },
  ask: {
    count: 2,
    rule: 'The next step ask needs exactly two messages, the answer message and one to the person who can help',
  },
  person: { count: 0, rule: 'The next step person has no messages, only a reason' },
}

const checkMessageCount = ({ nextStep, messages }: Draft): string[] => {
  const { count, rule } = MESSAGES_FOR_STEP[nextStep]
  return messages.length === count ? [] : [`${rule}. This draft has ${messages.length}`]
}

const checkReason = ({ reason }: Draft): string[] =>
  wordsIn(reason).length > 0 ? [] : ['The reason is empty. Say in one or two sentences why this is the next step']

const checkMessageTexts = ({ messages }: Draft): string[] =>
  messages.flatMap(({ text }, index) => (wordsIn(text).length > 0 ? [] : [`Message ${index + 1} has no text`]))

const checkAskRecipients = (
  messages: DraftMessage[],
  answer: AnswerMaterial,
  { helperAddresses, project }: KnownMaterial,
) => {
  const askerAddress = answer.asker.address
  const answerCount = messages.filter((message) => isAnswerFor(message, askerAddress)).length
  const unknownHelpers = messages.flatMap((message, index) =>
    isAnswerFor(message, askerAddress) || helperAddresses.some((address) => isSameAddress(message.to, address))
      ? []
      : [
          `Message ${index + 1} goes to "${message.to}", who is neither a contact of ${project} nor a person in the thread. Write only one address from read_request`,
        ],
  )
  if (messages.length !== MESSAGES_FOR_STEP.ask.count) return unknownHelpers
  if (answerCount !== 1)
    return [
      `Of the two messages, exactly one of them must go to ${askerAddress}, the person who asked, or have ${askerAddress} in copyTo when this person asks in their own email to send the answer to somebody else. The other one goes to the person who can help, with null in copyTo`,
      ...unknownHelpers,
    ]
  const problemsOfAnswer = messages.flatMap((message, index) =>
    isAnswerFor(message, askerAddress) ? checkAnswerReceiver(message, index + 1, answer) : [],
  )
  return [...problemsOfAnswer, ...unknownHelpers]
}

const checkRecipients = ({ nextStep, messages }: Draft, material: KnownMaterial): string[] => {
  const { answer } = material
  if (nextStep === 'person') return []
  if (!answer)
    return ['It is not known who outside the firm asked, so nobody can get a message. Use the next step person']
  return nextStep === 'reply'
    ? messages.flatMap((message, index) => checkAnswerReceiver(message, index + 1, answer))
    : checkAskRecipients(messages, answer, material)
}

const checkSourceCount = ({ nextStep, sources }: Draft): string[] =>
  nextStep === 'reply' && sources.length === 0
    ? ['A reply needs at least one source. Quote the project file or the email that has the answer']
    : []

const describeProblemOfSource = (
  { sourceId, quote }: Source,
  position: number,
  { sources, project }: KnownMaterial,
): string | null => {
  const source = sources.find(({ id }) => id === sourceId)
  if (!source) return `Source ${position}: "${sourceId}" is not an email of this thread or a project file of ${project}`
  if (wordsIn(quote).length === 0) return `Source ${position}: the quote is empty. Copy the words that prove the answer`
  return source.quotableTexts.some((text) => isQuotedIn(text, quote))
    ? null
    : `Source ${position}: the words "${quote}" are not in "${sourceId}". Copy one part of the text exactly, without leaving anything out`
}

const checkSources = ({ sources }: Draft, material: KnownMaterial): string[] =>
  sources.flatMap((source, index) => describeProblemOfSource(source, index + 1, material) ?? [])

const provenMaterial = (draft: Draft, material: KnownMaterial): Material[] => {
  const provenIds = draft.sources
    .filter((source, index) => describeProblemOfSource(source, index + 1, material) === null)
    .map(({ sourceId }) => sourceId)
  return [...material.threadMaterial, ...material.sources.filter(({ id }) => provenIds.includes(id))]
}

const checkFacts = (draft: Draft, material: KnownMaterial): string[] => {
  const proven = provenMaterial(draft, material)
  const provenTexts = proven.flatMap(({ quotableTexts }) => quotableTexts)
  const names = material.names.map(withoutAddresses)
  const datedTexts = proven.flatMap(({ quotableTexts, day }) =>
    quotableTexts.map((text) => ({ text: withoutAddresses(text), day })),
  )
  const textsWithAddresses = [...provenTexts, ...material.helperAddresses]
  const checkAddresses = (place: string, text: string): string[] =>
    findUnknownAddresses(text, textsWithAddresses).map(
      (address) =>
        `${place}: the address "${address}" is not in the thread, in a quoted source or in the contacts. Leave it out`,
    )
  const problemsOfMessages = draft.messages.flatMap(({ text }, index) => [
    ...findUnknownFacts(withoutAddresses(text), names, datedTexts).map(
      ({ written, meaning }) =>
        `Message ${index + 1}: "${written}"${meaning === null ? '' : ` (${meaning})`} is not in the thread or in a quoted source. Quote the source that has it and write it in the same way, with the name of the month in a date, or leave it out`,
    ),
    ...checkAddresses(`Message ${index + 1}`, text),
  ])
  return [...problemsOfMessages, ...checkAddresses('The reason', draft.reason)]
}

const checkAsk = ({ nextStep, messages }: Draft, { answer, colleagues, names, roles }: KnownMaterial): string[] =>
  nextStep === 'ask' && answer
    ? checkAskMessages(messages, { askerAddress: answer.asker.address, colleagues, names, roles })
    : []

const checkLanguages = ({ messages }: Draft, { answer }: KnownMaterial): string[] =>
  answer ? checkMessageLanguages(messages, { askerAddress: answer.asker.address, emails: answer.emails }) : []

export const describeUnknownRequest = (requestId: string): string =>
  `There is no open request with the id "${requestId}". Use an id from list_open_requests`

export const checkDraft = (draft: Draft, context: DraftContext): CheckedDraft => {
  const { request } = context
  const problemsOfForm = [...checkMessageCount(draft), ...checkReason(draft), ...checkMessageTexts(draft)]
  if (!request || request.id !== draft.requestId)
    return { outcome: 'refused', reasons: [describeUnknownRequest(draft.requestId), ...problemsOfForm] }
  const material = collectMaterial(request, context, draft)
  const reasons = [
    ...problemsOfForm,
    ...checkRecipients(draft, material),
    ...checkSourceCount(draft),
    ...checkSources(draft, material),
    ...checkFacts(draft, material),
    ...checkAsk(draft, material),
    ...checkLanguages(draft, material),
  ]
  return reasons.length === 0 ? { outcome: 'accepted', draft } : { outcome: 'refused', reasons }
}
