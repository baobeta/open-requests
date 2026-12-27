import { describeNextStep, viewDraft, viewDraftsNote, type DraftsNote, type DraftView } from './draftView.ts'
import type { FinderDescription } from './finder.ts'
import { splitAtQuote, type MarkedText } from './highlight.ts'
import { UNSORTED, type ListItem } from './list.ts'
import { isOutside, type Email, type Person, type Thread } from './mail.ts'
import { describeMark, type Mark } from './marks.ts'
import { NO_DRAFTS, type PageDraft, type PageDrafts } from './pageDrafts.ts'
import type { PageList } from './pageList.ts'
import { itemsInProject, longestWait, openItems, sortForPage, visibleItems, type PageState } from './pageState.ts'
import { endWithFullStop, formatDay, formatFullDay, quoted } from './wording.ts'

export type RowView = {
  id: string
  askedBy: string
  question: string
  project: string
  wait: string
  shareOfLongestWait: number
  isLongWait: boolean
  note: string | null
  draftSign: string | null
  isSelected: boolean
}

export type EmailView = {
  id: string
  from: string
  address: string
  recipients: string
  sentOn: string
  isOutside: boolean
  body: MarkedText
}

export type Warning = { title: string; text: string }

export type ThreadView = {
  id: string
  subject: MarkedText
  summary: string | null
  warning: Warning | null
  waitsOn: string
  canBeCleared: boolean
  emails: EmailView[]
  draft: DraftView | null
}

export type PageView = {
  headline: string
  detail: string
  finder: FinderDescription
  origin: string
  draftsNote: DraftsNote | null
  today: string
  earliestDay: string
  projectChoices: { project: string | null; label: string }[]
  groups: { project: string; rows: RowView[] }[]
  waiting: RowView[]
  cleared: { id: string; askedBy: string; question: string; note: string }[]
  notChecked: { id: string; subject: string; reason: string; isSelected: boolean }[]
  thread: ThreadView | null
  notice: { change: string; question: string } | null
  emptyMessage: string | null
  canShowAllProjects: boolean
}

const LONG_WAIT_DAYS = 14
const CHECK_THIS = 'Check this'

const count = (amount: number, singular: string, plural = `${singular}s`): string =>
  `${amount} ${amount === 1 ? singular : plural}`

const describeWait = (daysWaiting: number): string => (daysWaiting < 1 ? 'Today' : count(daysWaiting, 'day'))

const describeQuestion = ({ quote, isConfirmed }: ListItem): string => (isConfirmed ? quoted(quote) : quote)

const describeWarning = ({ quote, needsPersonToCheck, isConfirmed }: ListItem): Warning | null => {
  if (!needsPersonToCheck) return null
  return {
    title: CHECK_THIS,
    text: isConfirmed
      ? 'It is not clear if this was answered. Read the replies and decide.'
      : `The email does not contain ${quoted(quote)} in these exact words. Read the thread to see what was really asked.`,
  }
}

type FindDraft = (requestId: string) => PageDraft | undefined

type RowSettings = { longestDays: number; selectedId: string | null; findDraft: FindDraft }

const signOf = (draft: PageDraft | undefined): string | null => (draft ? describeNextStep(draft) : null)

const viewRow = (
  item: ListItem,
  note: string | null,
  { longestDays, selectedId, findDraft }: RowSettings,
): RowView => ({
  id: item.id,
  askedBy: item.askedBy,
  question: describeQuestion(item),
  project: item.project,
  wait: describeWait(item.daysWaiting),
  shareOfLongestWait: Math.max(0, item.daysWaiting) / Math.max(1, longestDays),
  isLongWait: item.daysWaiting >= LONG_WAIT_DAYS,
  note,
  draftSign: signOf(findDraft(item.id)),
  isSelected: item.id === selectedId,
})

const nameList = (people: Person[]): string => people.map(({ name }) => name).join(', ')

const viewEmail = (email: Email, item: ListItem | undefined): EmailView => ({
  id: email.id,
  from: email.from.name,
  address: email.from.address,
  recipients: `To ${nameList(email.to)}${email.cc.length > 0 ? `, copied ${nameList(email.cc)}` : ''}`,
  sentOn: formatFullDay(email.sentAt),
  isOutside: isOutside(email.from),
  body: splitAtQuote(email.body, item?.emailId === email.id ? item.quote : ''),
})

const viewSubject = ({ id, emails: [firstEmail] }: Thread, item: ListItem | undefined): MarkedText => {
  const subject = firstEmail?.subject ?? id
  const isAskedInFirstEmail = item !== undefined && item.emailId === firstEmail?.id
  const isMarkedInBody = isAskedInFirstEmail && splitAtQuote(firstEmail.body, item.quote).question !== ''
  return splitAtQuote(subject, isAskedInFirstEmail && !isMarkedInBody ? item.quote : '')
}

const describePlace = (project: string): string => (project === UNSORTED ? 'in unsorted emails' : `in ${project}`)

const summarizeQuestion = ({ askedBy, daysWaiting, project }: ListItem, mark: Mark | undefined): string => {
  const asked = daysWaiting < 1 ? 'today' : `${count(daysWaiting, 'day')} ago`
  return `Asked by ${askedBy} ${asked} ${describePlace(project)}${mark ? `. ${describeMark(mark)}` : ''}`
}

const viewQuestionThread = (
  thread: Thread,
  item: ListItem,
  mark: Mark | undefined,
  draft: DraftView | null,
): ThreadView => ({
  id: item.id,
  subject: viewSubject(thread, item),
  summary: summarizeQuestion(item, mark),
  warning: describeWarning(item),
  waitsOn: mark?.kind === 'waiting' ? mark.on : '',
  canBeCleared: true,
  emails: thread.emails.map((email) => viewEmail(email, item)),
  draft,
})

const viewUncheckedThread = (thread: Thread, reason: string): ThreadView => ({
  id: thread.id,
  subject: viewSubject(thread, undefined),
  summary: null,
  warning: {
    title: 'Could not be checked',
    text: `Any question in this thread is missing from the list, so please read it yourself. It stays on the page until a new check works. Reason: ${endWithFullStop(reason)}`,
  },
  waitsOn: '',
  canBeCleared: false,
  emails: thread.emails.map((email) => viewEmail(email, undefined)),
  draft: null,
})

const viewThread = (
  { items, notChecked, threads }: PageList,
  { selectedId, marks, copyResult }: PageState,
  findDraft: FindDraft,
): ThreadView | null => {
  const item = items.find(({ id }) => id === selectedId)
  const unchecked = notChecked.find(({ threadId }) => threadId === selectedId)
  const thread = threads.find(({ id }) => id === (item?.threadId ?? unchecked?.threadId))
  if (!thread) return null
  if (item) {
    const draft = findDraft(item.id)
    return viewQuestionThread(thread, item, marks[item.id], draft ? viewDraft(draft, copyResult) : null)
  }
  return unchecked ? viewUncheckedThread(thread, unchecked.reason) : null
}

const countPeople = (items: ListItem[], threads: Thread[]): number => {
  const emails = new Map(threads.flatMap((thread) => thread.emails).map((email) => [email.id, email]))
  return new Set(items.map(({ emailId, askedBy }) => emails.get(emailId)?.from.address.toLowerCase() ?? askedBy)).size
}

const describeOpen = (open: ListItem[]): string => {
  const questions = count(open.length, 'question')
  if (longestWait(open) < 1) return `${questions} from today`
  const days = count(longestWait(open), 'day')
  return open.length === 1 ? `${questions}, waiting for ${days}` : `${questions}, longest wait ${days}`
}

const describeDetail = (open: ListItem[], waitingCount: number, clearedCount: number): string => {
  const cleared = clearedCount > 0 ? `${count(clearedCount, 'question')} cleared` : ''
  const counted = open.length > 0 ? describeOpen(open) : cleared
  if (waitingCount === 0) return counted
  if (counted === '') return `${count(waitingCount, 'question is', 'questions are')} waiting on someone`
  return `${counted}. ${waitingCount} waiting on someone`
}

const hasCheckedNothing = ({ notChecked, threadCount }: PageList): boolean =>
  threadCount > 0 && notChecked.length === threadCount

const describeHeadline = (list: PageList, open: ListItem[], project: string | null): string => {
  const place = project === null ? '' : ` ${describePlace(project)}`
  const people = countPeople(open, list.threads)
  if (people > 0) return `${count(people, 'person is', 'people are')} waiting for your answer${place}`
  if (hasCheckedNothing(list)) return 'The emails could not be checked'
  const nothingLeft = `Nothing is left to answer${place}`
  const unchecked = list.notChecked.length
  if (project !== null || unchecked === 0) return nothingLeft
  return `${nothingLeft}, but ${count(unchecked, 'thread')} could not be checked`
}

const describeEmpty = (list: PageList, openEverywhere: number): string | null => {
  if (hasCheckedNothing(list))
    return 'Not one thread could be checked, so there may be open questions. The reasons are below.'
  if (openEverywhere > 0) return `Other projects still have ${count(openEverywhere, 'question')}.`
  if (list.items.length > 0) return null
  return `No open questions were found in ${count(list.threadCount - list.notChecked.length, 'checked thread')}.`
}

const viewProjectChoices = (items: ListItem[], marks: PageState['marks']): PageView['projectChoices'] => {
  const projects = [...new Set(items.map(({ project }) => project))].toSorted((first, second) =>
    first.localeCompare(second, 'en', { numeric: true }),
  )
  if (projects.length < 2) return []
  const countOpen = (project: string | null): number => openItems(itemsInProject(items, project), marks).length
  return [
    { project: null, label: `All projects (${countOpen(null)})` },
    ...projects.map((project) => ({ project, label: `${project} (${countOpen(project)})` })),
  ]
}

const viewNotice = (items: ListItem[], { lastChange, marks }: PageState): PageView['notice'] => {
  const item = items.find(({ id }) => id === lastChange?.itemId)
  if (!item) return null
  const mark = marks[item.id]
  return { change: mark ? describeMark(mark) : 'Back on the list', question: describeQuestion(item) }
}

const createFindDraft = (drafts: PageDrafts): FindDraft => {
  const draftsByRequest = new Map(
    drafts.outcome === 'read' ? drafts.drafts.map((draft) => [draft.requestId, draft]) : [],
  )
  return (requestId) => draftsByRequest.get(requestId)
}

export const viewPage = (list: PageList, state: PageState, drafts: PageDrafts = NO_DRAFTS): PageView => {
  const { marks, project, projectOrder, selectedId } = state
  const { open, waiting } = visibleItems(list, state)
  const cleared = itemsInProject(sortForPage(list.items, projectOrder), project).filter(
    ({ id }) => marks[id] && marks[id].kind !== 'waiting',
  )
  const openEverywhere = openItems(list.items, marks).length
  const longestDays = longestWait(list.items)
  const findDraft = createFindDraft(drafts)
  const rowSettings: RowSettings = { longestDays, selectedId, findDraft }
  return {
    headline: describeHeadline(list, open, project),
    detail: describeDetail(open, waiting.length, cleared.length),
    finder: list.finder,
    origin: `${count(list.threadCount, 'thread')} of ${list.mailboxName}, as of ${formatDay(list.checkedAt)}`,
    draftsNote: list.items.length > 0 ? viewDraftsNote(drafts) : null,
    today: `Today, ${formatDay(list.checkedAt)}`,
    earliestDay: longestDays < 1 ? '' : `${count(longestDays, 'day')} ago`,
    projectChoices: viewProjectChoices(list.items, marks),
    groups: [...Map.groupBy(open, (item) => item.project)].map(([name, projectItems]) => ({
      project: name,
      rows: projectItems.map((item) => viewRow(item, item.needsPersonToCheck ? CHECK_THIS : null, rowSettings)),
    })),
    waiting: waiting.map((item) => {
      const mark = marks[item.id]
      const person = mark?.kind === 'waiting' ? mark.on : ''
      return viewRow(item, `${item.project}, waiting on ${person}`, rowSettings)
    }),
    cleared: cleared.flatMap((item) => {
      const mark = marks[item.id]
      if (!mark) return []
      const note = `${item.project}, ${describeMark(mark).toLowerCase()}`
      return [{ id: item.id, askedBy: item.askedBy, question: describeQuestion(item), note }]
    }),
    notChecked: list.notChecked.map(({ threadId, subject, reason }) => ({
      id: threadId,
      subject,
      reason,
      isSelected: threadId === selectedId,
    })),
    thread: viewThread(list, state, findDraft),
    notice: viewNotice(list.items, state),
    emptyMessage: open.length === 0 ? describeEmpty(list, openEverywhere) : null,
    canShowAllProjects: open.length === 0 && openEverywhere > 0,
  }
}
