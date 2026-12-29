import { z } from 'zod'
import { readAddressList } from './addressList.ts'
import { isSameAddress } from './addresses.ts'
import type { Failure } from './commandResult.ts'
import { EVERY_THREAD_IS_GONE, UNKNOWN_GMAIL_ANSWER } from './gmailFetch.ts'
import { readHtml } from './htmlText.ts'
import type { Email, Person, Thread } from './mail.ts'
import { withoutQuotedEmails } from './quotedEmails.ts'

type GmailHeader = { name?: string | null | undefined; value?: string | null | undefined }

export type GmailPart = {
  mimeType?: string | null | undefined
  filename?: string | null | undefined
  headers?: GmailHeader[] | null | undefined
  body?: { data?: string | null | undefined } | null | undefined
  parts?: GmailPart[] | null | undefined
}

export type ConversionSettings = { ownAddress: string; decodeBody: (data: string) => string }

export type AskedThread = { id: string; answer: unknown; isGone: boolean }

export type ReadThreads = {
  threads: Thread[]
  readIds: string[]
  goneIds: string[]
  leftOutIds: string[]
  withoutTextOf: Record<string, number>
  lastEmailAtOf: Record<string, string>
}

export type ConvertedThreads =
  | ({ outcome: 'converted'; leftOutCount: number; withoutTextCount: number } & Pick<
      ReadThreads,
      'threads' | 'lastEmailAtOf'
    >)
  | Failure

export const SKIPPED_LABELS = ['DRAFT', 'SPAM', 'TRASH', 'CHAT']
const SENT_LABEL = 'SENT'
const ATTACHED_EMAIL_START = 'message/'
const UNKNOWN_SENDER: Person = { name: 'Unknown sender', address: '' }
const NO_SUBJECT = 'No subject'
const MILLISECONDS = /^\d{1,15}$/
const DEEPEST_PARTS_READ = 20

const partsTooDeepToRead = z.unknown().transform((): GmailPart[] => [])

const buildPartSchema = (levelsBelow: number): z.ZodType<GmailPart> =>
  z.object({
    mimeType: z.string().nullish(),
    filename: z.string().nullish(),
    headers: z.array(z.object({ name: z.string().nullish(), value: z.string().nullish() })).nullish(),
    body: z.object({ data: z.string().nullish() }).nullish(),
    parts: levelsBelow === 0 ? partsTooDeepToRead : z.array(buildPartSchema(levelsBelow - 1)).nullish(),
  })

const partSchema = buildPartSchema(DEEPEST_PARTS_READ)

const messageSchema = z.object({
  id: z.string().min(1),
  internalDate: z.string().regex(MILLISECONDS).transform(Number),
  labelIds: z.array(z.string()).nullish(),
  payload: partSchema.nullish(),
})

const threadSchema = z.object({ id: z.string().min(1), messages: z.array(messageSchema).nullish() })

type GmailMessage = z.infer<typeof messageSchema>

const NULL_CHARACTER = '\u0000'

const withoutUnstorableCharacters = (text: string): string => text.replaceAll(NULL_CHARACTER, '').toWellFormed()

const isWritten = (text: string): boolean => text.trim() !== ''

const readPart = (part: GmailPart, decodeBody: ConversionSettings['decodeBody']): string => {
  const { mimeType, filename, body, parts } = part
  if (filename || mimeType?.startsWith(ATTACHED_EMAIL_START)) return ''
  if (mimeType === 'text/plain') return decodeBody(body?.data ?? '')
  if (mimeType === 'text/html') return readHtml(decodeBody(body?.data ?? ''))
  const texts = (parts ?? []).map((child) => readPart(child, decodeBody)).filter(isWritten)
  return mimeType === 'multipart/alternative' ? (texts[0] ?? '') : texts.join('\n')
}

const readHeader = ({ payload }: GmailMessage, wantedName: string): string =>
  withoutUnstorableCharacters(
    payload?.headers?.find(({ name }) => name?.toLowerCase() === wantedName.toLowerCase())?.value ?? '',
  ).trim()

const convertMessage = (message: GmailMessage, { ownAddress, decodeBody }: ConversionSettings): Email => {
  const readReceivers = (header: string): Person[] =>
    readAddressList(readHeader(message, header)).map((person) =>
      isSameAddress(person.address, ownAddress) ? { ...person, isOwn: true } : person,
    )
  const [sender = UNKNOWN_SENDER] = readAddressList(readHeader(message, 'From'))
  const wasSentByGmailForOwner = message.labelIds?.includes(SENT_LABEL) ?? false
  return {
    id: message.id,
    sentAt: new Date(message.internalDate).toISOString(),
    from: wasSentByGmailForOwner ? { ...sender, isOwn: true } : sender,
    to: readReceivers('To'),
    cc: readReceivers('Cc'),
    subject: readHeader(message, 'Subject') || NO_SUBJECT,
    body: withoutQuotedEmails(withoutUnstorableCharacters(readPart(message.payload ?? {}, decodeBody))),
  }
}

export const countEmails = (threads: Thread[]): number => threads.reduce((sum, { emails }) => sum + emails.length, 0)

const isEmailToRead = ({ labelIds }: GmailMessage): boolean =>
  !SKIPPED_LABELS.some((label) => labelIds?.includes(label))

export const convertGmailThreads = (answers: unknown[], settings: ConversionSettings): ConvertedThreads => {
  const gmailThreads = answers.flatMap((answer) => threadSchema.safeParse(answer).data ?? [])
  if (gmailThreads.length === 0 && answers.length > 0) return UNKNOWN_GMAIL_ANSWER
  const threads = gmailThreads.map(({ id, messages }): Thread => ({
    id,
    emails: (messages ?? [])
      .filter(isEmailToRead)
      .toSorted((first, second) => first.internalDate - second.internalDate)
      .map((message) => convertMessage(message, settings)),
  }))
  const readableThreads = threads.map(({ id, emails }) => ({
    id,
    emails: emails.filter(({ body }) => isWritten(body)),
  }))
  return {
    outcome: 'converted',
    threads: readableThreads.filter(({ emails }) => emails.length > 0),
    leftOutCount: answers.length - gmailThreads.length,
    withoutTextCount: countEmails(threads) - countEmails(readableThreads),
    lastEmailAtOf: Object.fromEntries(
      threads.flatMap(({ id, emails }) => emails.slice(-1).map(({ sentAt }) => [id, sentAt])),
    ),
  }
}

export const convertEachThread = (asked: AskedThread[], settings: ConversionSettings): ReadThreads => {
  const converted = asked.map(({ id, answer }) => ({ id, ...convertGmailThreads([answer], settings) }))
  return {
    threads: converted.flatMap((one) => (one.outcome === 'converted' ? one.threads : [])),
    readIds: asked.map(({ id }) => id),
    goneIds: asked.flatMap(({ id, isGone }) => (isGone ? [id] : [])),
    leftOutIds: converted.flatMap(({ id, outcome }) => (outcome === 'failed' ? [id] : [])),
    withoutTextOf: Object.fromEntries(
      converted.flatMap((one) =>
        one.outcome === 'converted' && one.withoutTextCount > 0 ? [[one.id, one.withoutTextCount]] : [],
      ),
    ),
    lastEmailAtOf: Object.assign({}, ...converted.map((one) => (one.outcome === 'converted' ? one.lastEmailAtOf : {}))),
  }
}

export const findReasonForNothing = (asked: AskedThread[], { leftOutIds }: ReadThreads): Failure | null => {
  if (asked.length === 0 || leftOutIds.length < asked.length) return null
  return asked.every(({ isGone }) => isGone) ? EVERY_THREAD_IS_GONE : UNKNOWN_GMAIL_ANSWER
}
