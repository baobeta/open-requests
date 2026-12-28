import type { NextStep } from './draft.ts'
import type { MarkedText } from './highlight.ts'
import type { PageDraft, PageDraftMessage, PageDrafts, PageDraftSource } from './pageDrafts.ts'
import type { CopyResult, MessageId } from './pageState.ts'
import { endWithFullStop, formatDayWithYear, quoted } from './wording.ts'

export type DraftMessageView = {
  id: MessageId
  receiver: string
  address: string
  copyNote: string
  text: string
  copyLabel: string
  spokenCopyLabel: string
  copyStatus: string
  hasCopyFailed: boolean
}

export type DraftView = {
  nextStep: string
  jumpLabel: string
  reason: string
  note: string
  messages: DraftMessageView[]
  sources: { title: string; day: string; passages: MarkedText[] }[]
}

export type DraftsNote = { title: string; text: string }

const NOTE_ON_MESSAGES =
  'AI wrote this and it was not sent. Read it and correct it before you send it yourself. Copying sends nothing, and the question stays on the list until you clear it.'
const NOTE_WITHOUT_MESSAGES = 'AI wrote this and nothing was sent. Read the emails before you decide.'

const NOTES: Record<NextStep, string> = {
  reply: NOTE_ON_MESSAGES,
  ask: NOTE_ON_MESSAGES,
  person: NOTE_WITHOUT_MESSAGES,
}

const CHECK_RECEIVER = 'Check who should get this message.'
const COPIED = 'Copied'
const COPY_FAILED = 'This browser did not allow copying. Select the text and copy it yourself.'

export const describeNextStep = ({ nextStep, messages }: PageDraft): string => {
  switch (nextStep) {
    case 'reply':
      return 'Reply is ready'
    case 'ask':
      return `Ask ${messages.find(({ isAnswer }) => !isAnswer)?.name ?? 'someone else'} first`
    case 'person':
      return 'You decide'
  }
}

const identifyMessage = ({ isAnswer }: PageDraftMessage): MessageId => (isAnswer ? 'answer' : 'question')

const describeCopy = ({ copyTo, wish }: PageDraftMessage): string => {
  if (copyTo === null) return ''
  const note = `Copy to: ${copyTo.name} (${copyTo.address})`
  if (wish === null) return `${note}. Their words that name this receiver were not found. ${CHECK_RECEIVER}`
  const noteWithWords = `${note}, who wrote: ${quoted(wish.words)}`
  return wish.laterWords.length === 0
    ? noteWithWords
    : `${noteWithWords} Later they wrote: ${wish.laterWords.map(quoted).join(' ')} ${CHECK_RECEIVER}`
}

const viewMessage = (message: PageDraftMessage, copyOutcome: CopyResult['outcome'] | null): DraftMessageView => {
  const id = identifyMessage(message)
  const copyLabel = copyOutcome === 'copied' ? COPIED : 'Copy'
  return {
    id,
    receiver: message.name,
    address: message.address,
    copyNote: describeCopy(message),
    text: message.text,
    copyLabel,
    spokenCopyLabel: `${copyLabel}: ${id} to ${message.name}`,
    copyStatus: copyOutcome === null ? '' : copyOutcome === 'copied' ? COPIED : COPY_FAILED,
    hasCopyFailed: copyOutcome === 'failed',
  }
}

const viewSource = ({ title, day, passages }: PageDraftSource) => ({
  title,
  day: day === null || Number.isNaN(Date.parse(day)) ? '' : formatDayWithYear(day),
  passages,
})

export const viewDraft = (draft: PageDraft, copyResult: CopyResult | null): DraftView => {
  const copyOutcomeOf = (message: PageDraftMessage) =>
    copyResult?.requestId === draft.requestId && copyResult.messageId === identifyMessage(message)
      ? copyResult.outcome
      : null
  return {
    nextStep: describeNextStep(draft),
    jumpLabel: `${describeNextStep(draft)}. ${draft.messages.length > 0 ? 'Show the draft' : 'Show why'}`,
    reason: endWithFullStop(draft.reason),
    note: NOTES[draft.nextStep],
    messages: draft.messages
      .toSorted((first, second) => Number(first.isAnswer) - Number(second.isAnswer))
      .map((message) => viewMessage(message, copyOutcomeOf(message))),
    sources: draft.sources.map(viewSource),
  }
}

const describeUnlistedDrafts = (count: number): DraftsNote => ({
  title: count === 1 ? '1 saved draft is not shown' : `${count} saved drafts are not shown`,
  text: `${count === 1 ? 'It belongs to a question' : 'They belong to questions'} that this finder does not list. The agent may have used another finder. If so, restart the page with the same one.`,
})

export const viewDraftsNote = (drafts: PageDrafts): DraftsNote | null => {
  if (drafts.outcome === 'broken')
    return {
      title: 'The drafts could not be read',
      text: `${endWithFullStop(drafts.reason)} The list below does not need the drafts.`,
    }
  if (drafts.unlistedCount > 0) return describeUnlistedDrafts(drafts.unlistedCount)
  if (drafts.drafts.length > 0) return null
  return {
    title: 'No drafts yet',
    text: 'To let Claude prepare replies, run “npm run agent” in a second terminal, then reload this page. It costs money.',
  }
}
