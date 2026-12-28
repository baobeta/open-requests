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
import type { CopyResult } from './pageState.ts'
import { countOf, endWithFullStop, formatDayWithYear, joinDetails } from './wording.ts'

export type DraftMessageView = {
  stepNumber: number | null
  heading: string
  details: string
  address: string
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
  const asker = draft.messages.find(({ hasAsked }) => hasAsked)
  if (!asker || draft.nextStep === 'person') return describeNextStep(draft)
  return draft.nextStep === 'reply'
    ? `The reply to ${asker.name} is ready`
    : `${describeNextStep(draft)}, then tell ${asker.name}`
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

type MessageSettings = { stepNumber: number | null; role: string | null; copyOutcome: DraftMessageView['copyOutcome'] }

const viewMessage = (
  { name, address, text }: PageDraftMessage,
  { stepNumber, role, copyOutcome }: MessageSettings,
): DraftMessageView => {
  const copyText = copyOutcome === 'copied' ? COPIED : COPY
  const copyLabel = `${copyText}: message to ${name}`
  return {
    stepNumber,
    heading: `To ${name}`,
    details: joinDetails(role, name === address ? null : address),
    address,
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
  messages.toSorted((first, second) => Number(first.hasAsked) - Number(second.hasAsked))

export const viewDraft = (draft: PageDraft, drafts: PageDrafts, copyResults: CopyResult[]): DraftView => {
  const findCopyOutcome = (message: PageDraftMessage) =>
    copyResults.find(({ requestId, address }) => requestId === draft.requestId && address === message.address)
      ?.outcome ?? null
  return {
    kind: draft.nextStep,
    label: NEXT_STEP,
    title: describeTitle(draft),
    reason: endWithFullStop(draft.reason),
    messages: putHelpersFirst(draft).map((message, index) =>
      viewMessage(message, {
        stepNumber: draft.nextStep === 'ask' ? index + 1 : null,
        role: findRoleOnPage(drafts, message.address),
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
