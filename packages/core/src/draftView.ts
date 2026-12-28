import type { NextStep } from './draft.ts'
import type { MarkedText } from './highlight.ts'
import {
  findHelper,
  findRoleOnPage,
  type PageDraft,
  type PageDraftMessage,
  type PageDrafts,
  type PageDraftSource,
} from './pageDrafts.ts'
import type { CopyResult, MessageId } from './pageState.ts'
import { countOf, endWithFullStop, formatDayWithYear, joinDetails, quoted, writeDatesInWords } from './wording.ts'

export type DraftMessageView = {
  messageId: MessageId
  stepNumber: number | null
  heading: string
  details: string
  copyNote: string
  text: string
  copyText: string
  copyLabel: string
  copyStatus: string
  copyOutcome: CopyResult['outcome'] | null
}

export type SourceView = { title: string; day: string; passages: MarkedText[] }

export type SourcesView = { showLabel: string; hideLabel: string; list: SourceView[] }

export type DraftView = {
  kind: NextStep
  label: string
  title: string
  reason: string
  messages: DraftMessageView[]
  sources: SourcesView | null
  note: string
}

export type Note = { title: string; text: string }

const NOTE_ON_MESSAGES = 'Written by AI. Nothing is sent. Check it before you send it.'
const NOTE_WITHOUT_MESSAGES = 'Written by AI. Nothing is sent. Read the emails before you decide.'

const NEXT_STEP = 'Next step'
const PREPARED_EARLIER = 'Prepared earlier'

const CHECK_RECEIVER = 'Check who should get this message.'

const COPY = 'Copy'
const COPIED = 'Copied'
const COPY_FAILED = 'This browser did not allow copying. Select the text and copy it yourself.'

export const describeNextStep = (draft: PageDraft): string => {
  switch (draft.nextStep) {
    case 'reply':
      return 'Reply is ready'
    case 'ask':
      return `Ask ${findHelper(draft)?.name ?? 'someone else'} first`
    case 'person':
      return 'You decide'
  }
}

const describeTitle = (draft: PageDraft): string => {
  const answer = draft.messages.find(({ isAnswer }) => isAnswer)
  if (!answer || draft.nextStep === 'person') return describeNextStep(draft)
  return draft.nextStep === 'reply'
    ? `The reply to ${answer.name} is ready`
    : `${describeNextStep(draft)}, then tell ${answer.name}`
}

const describeCopy = (outcome: DraftMessageView['copyOutcome'], copyLabel: string): string => {
  if (outcome === null) return ''
  return outcome === 'copied' ? copyLabel : COPY_FAILED
}

const describeEarlierTitle = ([firstMessage, ...otherMessages]: PageDraftMessage[]): string => {
  if (!firstMessage) return 'This needed your decision'
  const names = [firstMessage, ...otherMessages].map(({ name }) => name).join(' and ')
  return `${otherMessages.length > 0 ? 'Messages' : 'Message'} to ${names}`
}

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

type MessageSettings = { stepNumber: number | null; role: string | null; copyOutcome: DraftMessageView['copyOutcome'] }

const viewMessage = (
  message: PageDraftMessage,
  { stepNumber, role, copyOutcome }: MessageSettings,
): DraftMessageView => {
  const { name, address, text } = message
  const copyText = copyOutcome === 'copied' ? COPIED : COPY
  const copyLabel = `${copyText}: ${stepNumber === null ? 'message' : `message ${stepNumber}`} to ${name}`
  return {
    messageId: identifyMessage(message),
    stepNumber,
    heading: `To ${name}`,
    details: joinDetails(role, name === address ? null : address),
    copyNote: describeCopyReceiver(message),
    text,
    copyText,
    copyLabel,
    copyStatus: describeCopy(copyOutcome, copyLabel),
    copyOutcome,
  }
}

const viewSource = ({ title, day, passages }: PageDraftSource): SourceView => ({
  title,
  day: day === null || Number.isNaN(Date.parse(day)) ? '' : formatDayWithYear(day),
  passages,
})

const viewSources = (sources: PageDraftSource[]): SourcesView | null =>
  sources.length === 0
    ? null
    : {
        showLabel: `Show the sources (${sources.length})`,
        hideLabel: `Hide the sources (${sources.length})`,
        list: sources.map(viewSource),
      }

const putHelpersFirst = ({ messages }: PageDraft): PageDraftMessage[] =>
  messages.toSorted((first, second) => Number(first.isAnswer) - Number(second.isAnswer))

export const viewDraft = (draft: PageDraft, drafts: PageDrafts, copyResults: CopyResult[]): DraftView => {
  const findCopyOutcome = (message: PageDraftMessage) =>
    copyResults.find(
      ({ requestId, messageId }) => requestId === draft.requestId && messageId === identifyMessage(message),
    )?.outcome ?? null
  return {
    kind: draft.nextStep,
    label: NEXT_STEP,
    title: describeTitle(draft),
    reason: endWithFullStop(writeDatesInWords(draft.reason)),
    messages: putHelpersFirst(draft).map((message, index) =>
      viewMessage(message, {
        stepNumber: draft.nextStep === 'ask' ? index + 1 : null,
        role: findRoleOnPage(drafts, message),
        copyOutcome: findCopyOutcome(message),
      }),
    ),
    sources: viewSources(draft.sources),
    note: draft.messages.length > 0 ? NOTE_ON_MESSAGES : NOTE_WITHOUT_MESSAGES,
  }
}

export const viewEarlierDraft = (draft: PageDraft, drafts: PageDrafts, copyResults: CopyResult[]): DraftView => ({
  ...viewDraft(draft, drafts, copyResults),
  label: PREPARED_EARLIER,
  title: describeEarlierTitle(putHelpersFirst(draft)),
})

const describeUnlistedDrafts = (count: number): Note => ({
  title: `${countOf(count, 'prepared reply is', 'prepared replies are')} not shown`,
  text: `${count === 1 ? 'It belongs to a question that is' : 'They belong to questions that are'} not on this list. Claude may have prepared them for a list from another finder. If so, start the page again with the same finder.`,
})

export const viewDraftsNote = (drafts: PageDrafts): Note | null => {
  if (drafts.outcome === 'broken')
    return {
      title: 'The prepared replies could not be read',
      text: `${endWithFullStop(drafts.reason)} The list of questions is still complete.`,
    }
  if (drafts.unlistedCount > 0) return describeUnlistedDrafts(drafts.unlistedCount)
  if (drafts.drafts.length > 0) return null
  return {
    title: 'No prepared replies yet',
    text: 'To let Claude prepare replies, run “vp run agent” in a second terminal, then reload this page. It costs money.',
  }
}
