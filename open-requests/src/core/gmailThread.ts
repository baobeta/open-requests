import { z } from 'zod'
import { readAddressList } from './addressList.ts'
import { isSameAddress } from './addresses.ts'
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

export type ConvertedThreads =
  | { outcome: 'converted'; threads: Thread[]; withoutTextCount: number }
  | { outcome: 'failed'; reason: string }

const UNKNOWN_ANSWER = 'Gmail sent emails in a form that this tool does not know. Nothing was saved'
const SKIPPED_LABELS = ['DRAFT', 'SPAM', 'TRASH', 'CHAT']
const SENT_LABEL = 'SENT'
const ATTACHED_EMAIL_START = 'message/'
const UNKNOWN_SENDER: Person = { name: 'Unknown sender', address: '' }
const NO_SUBJECT = 'No subject'
const MILLISECONDS = /^\d{1,15}$/

const partSchema: z.ZodType<GmailPart> = z.lazy(() =>
  z.object({
    mimeType: z.string().nullish(),
    filename: z.string().nullish(),
    headers: z.array(z.object({ name: z.string().nullish(), value: z.string().nullish() })).nullish(),
    body: z.object({ data: z.string().nullish() }).nullish(),
    parts: z.array(partSchema).nullish(),
  }),
)

const messageSchema = z.object({
  id: z.string().min(1),
  internalDate: z.string().regex(MILLISECONDS).transform(Number),
  labelIds: z.array(z.string()).nullish(),
  payload: partSchema.nullish(),
})

const threadsSchema = z.array(z.object({ id: z.string().min(1), messages: z.array(messageSchema).nullish() }))

type GmailMessage = z.infer<typeof messageSchema>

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
  payload?.headers?.find(({ name }) => name?.toLowerCase() === wantedName.toLowerCase())?.value?.trim() ?? ''

const convertMessage = (message: GmailMessage, { ownAddress, decodeBody }: ConversionSettings): Email => {
  const readPeople = (header: string): Person[] =>
    readAddressList(readHeader(message, header)).map((person) =>
      isSameAddress(person.address, ownAddress) ? { ...person, isOwn: true } : person,
    )
  const [sender = UNKNOWN_SENDER] = readPeople('From')
  return {
    id: message.id,
    sentAt: new Date(message.internalDate).toISOString(),
    from: message.labelIds?.includes(SENT_LABEL) ? { ...sender, isOwn: true } : sender,
    to: readPeople('To'),
    cc: readPeople('Cc'),
    subject: readHeader(message, 'Subject') || NO_SUBJECT,
    body: withoutQuotedEmails(readPart(message.payload ?? {}, decodeBody)),
  }
}

export const countEmails = (threads: Thread[]): number => threads.reduce((sum, { emails }) => sum + emails.length, 0)

const isEmailToRead = ({ labelIds }: GmailMessage): boolean =>
  !SKIPPED_LABELS.some((label) => labelIds?.includes(label))

export const convertGmailThreads = (answers: unknown[], settings: ConversionSettings): ConvertedThreads => {
  const gmailThreads = threadsSchema.safeParse(answers)
  if (!gmailThreads.success) return { outcome: 'failed', reason: UNKNOWN_ANSWER }
  const threads = gmailThreads.data.map(({ id, messages }): Thread => ({
    id,
    emails: (messages ?? [])
      .filter(isEmailToRead)
      .toSorted((first, second) => first.internalDate - second.internalDate)
      .map((message) => convertMessage(message, settings)),
  }))
  const readableThreads = threads.map(({ id, emails }) => ({ id, emails: emails.filter(({ body }) => isWritten(body)) }))
  return {
    outcome: 'converted',
    threads: readableThreads.filter(({ emails }) => emails.length > 0),
    withoutTextCount: countEmails(threads) - countEmails(readableThreads),
  }
}
