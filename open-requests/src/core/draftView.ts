import type { MarkedText } from './highlight.ts'
import type { Person } from './mail.ts'
import {
  findHelper,
  type PageDraft,
  type PageDraftMessage,
  type PageDrafts,
  type PageDraftSource,
} from './pageDrafts.ts'
import type { CopyResult, MessageId } from './pageState.ts'
import { countOf, endWithFullStop, formatDay, formatDayWithYear, joinDetails, quoted } from './wording.ts'

export type Note = { title: string; text: string }

export type CopyView = { text: string; label: string; status: string; outcome: CopyResult['outcome'] | null }

export type MessageCard = {
  kind: 'written-by-ai' | 'nothing-prepared'
  note: string
  step: string | null
  receiver: string
  address: string
  text: string
  copyNote: string
  messageId: MessageId | null
  copy: CopyView | null
}

export type SourceView = { title: string; day: string; passages: MarkedText[] }

export type SourcesView = { label: string; list: SourceView[] }

export type PreparedView = { intro: string | null; cards: MessageCard[]; sources: SourcesView | null }

const WRITTEN_BY_AI = 'Written by AI. Check it before you copy.'
const NOTHING_PREPARED = 'Nothing prepared. Write this reply yourself.'
const NO_REPLY_PREPARED = 'No reply was prepared for this question. Read the email and answer it yourself.'

const COPY = 'Copy message'
const COPIED = 'Copied'
const COPY_FAILED = 'This browser did not allow copying. Select the text and copy it yourself.'

const viewCopy = (name: string, outcome: CopyView['outcome']): CopyView => {
  if (outcome === 'copied') {
    const label = `${COPIED}: message to ${name}`
    return { text: COPIED, label, status: label, outcome }
  }
  return { text: COPY, label: `${COPY} to ${name}`, status: outcome === 'failed' ? COPY_FAILED : '', outcome }
}

const addressBesideName = ({ name, address }: Person): string => (name === address ? '' : address)

const describeStep = (draft: PageDraft, { name, isAnswer }: PageDraftMessage): string | null => {
  if (!findHelper(draft)) return null
  return isAnswer ? `Then, tell ${name}` : `First, ask ${name}`
}

const CHECK_RECEIVER = 'Check who should get this message.'

const identifyMessage = ({ isAnswer }: PageDraftMessage): MessageId => (isAnswer ? 'answer' : 'question')

const describeCopyReceiver = ({ copyTo, wish }: PageDraftMessage): string => {
  if (copyTo === null) return ''
  const note = `Copy to: ${copyTo.name} (${copyTo.address})`
  if (wish === null) return `${note}. Their words that name this receiver were not found. ${CHECK_RECEIVER}`
  const noteWithWords = `${note}, who wrote: ${quoted(wish.words)}`
  return wish.laterWords.length === 0
    ? noteWithWords
    : `${noteWithWords} Later they wrote: ${wish.laterWords.map(quoted).join(' ')} ${CHECK_RECEIVER}`
}

const viewMessage = (draft: PageDraft, message: PageDraftMessage, copyResults: CopyResult[]): MessageCard => {
  const copyResult = copyResults.find(
    ({ requestId, messageId }) => requestId === draft.requestId && messageId === identifyMessage(message),
  )
  return {
    kind: 'written-by-ai',
    note: WRITTEN_BY_AI,
    step: describeStep(draft, message),
    receiver: message.name,
    address: addressBesideName(message),
    text: message.text,
    copyNote: describeCopyReceiver(message),
    messageId: identifyMessage(message),
    copy: viewCopy(message.name, copyResult?.outcome ?? null),
  }
}

const viewNothingPrepared = (asker: Person, reason: string): MessageCard => ({
  kind: 'nothing-prepared',
  note: NOTHING_PREPARED,
  step: null,
  receiver: asker.name,
  address: addressBesideName(asker),
  text: reason,
  copyNote: '',
  messageId: null,
  copy: null,
})

const formatKnownDay = (day: string | null, format: (day: string) => string): string =>
  day === null || Number.isNaN(Date.parse(day)) ? '' : format(day)

const viewSources = (sources: PageDraftSource[]): SourcesView | null =>
  sources.length === 0
    ? null
    : {
        label: `Facts taken from: ${sources.map(({ title, day }) => joinDetails(title, formatKnownDay(day, formatDay))).join('; ')}`,
        list: sources.map(({ title, day, passages }) => ({
          title,
          day: formatKnownDay(day, formatDayWithYear),
          passages,
        })),
      }

const putHelpersFirst = ({ messages }: PageDraft): PageDraftMessage[] =>
  messages.toSorted((first, second) => Number(first.isAnswer) - Number(second.isAnswer))

export const viewPrepared = (draft: PageDraft | undefined, asker: Person, copyResults: CopyResult[]): PreparedView => {
  if (!draft) return { intro: null, cards: [viewNothingPrepared(asker, NO_REPLY_PREPARED)], sources: null }
  const reason = endWithFullStop(draft.reason)
  return {
    intro: draft.nextStep === 'ask' ? reason : null,
    cards:
      draft.nextStep === 'person'
        ? [viewNothingPrepared(asker, reason)]
        : putHelpersFirst(draft).map((message) => viewMessage(draft, message, copyResults)),
    sources: viewSources(draft.sources),
  }
}

const describeUnlistedDrafts = (count: number): Note => ({
  title: `${countOf(count, 'saved draft is', 'saved drafts are')} not shown`,
  text: `${count === 1 ? 'It belongs to a question that is' : 'They belong to questions that are'} not on this list. Claude may have prepared them for a list from another finder. If so, start the page again with the same finder.`,
})

export const viewDraftsNote = (drafts: PageDrafts): Note | null => {
  if (drafts.outcome === 'broken')
    return {
      title: 'The drafts could not be read',
      text: `${endWithFullStop(drafts.reason)} The list of questions is still complete.`,
    }
  if (drafts.unlistedCount > 0) return describeUnlistedDrafts(drafts.unlistedCount)
  if (drafts.drafts.length > 0) return null
  return {
    title: 'No drafts yet',
    text: 'To let Claude prepare replies, run “npm run agent” in a second terminal, then reload this page. It costs money.',
  }
}
