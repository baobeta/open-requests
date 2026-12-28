import { viewDraftsNote, viewPrepared, type Note, type PreparedView } from './draftView.ts'
import { splitAtQuote, type MarkedText } from './highlight.ts'
import { UNSORTED, type ListItem } from './list.ts'
import { isOutside, type Email, type Person, type Thread } from './mail.ts'
import { describeMark, readPersonName, type Mark } from './marks.ts'
import { findDraft, findHelper, findRoleOnPage, type PageDraft, type PageDrafts } from './pageDrafts.ts'
import type { PageList } from './pageList.ts'
import {
  PREPARED_STEPS,
  preparedStepOf,
  questionsAt,
  rowIdsBeforeLastChange,
  type PageContext,
  type PageState,
  type Place,
  type PreparedStep,
  type QuestionAction,
  type StepFilter,
  type ViewName,
} from './pageState.ts'
import {
  countOf,
  endWithFullStop,
  formatDay,
  formatDayWithWeekday,
  formatFullDay,
  joinDetails,
  onOneLine,
  quoted,
} from './wording.ts'

export type PageMaterial = PageContext & { list: PageList }

type Choice = { label: string; count: number; isSelected: boolean }

export type ViewChoice = Choice & { view: ViewName }

export type StepChoice = Choice & { step: StepFilter }

export type ProjectChoice = Choice & { project: string | null }

export type RowStatus = { kind: PreparedStep | 'waiting' | 'cleared' | 'check'; label: string }

export type QuestionRow = {
  kind: 'question'
  id: string
  wait: { amount: string; unit: string } | null
  waitShare: number
  question: string
  person: string
  status: RowStatus | null
  note: string
  label: string
  isSelected: boolean
}

export type ChangedRow = { kind: 'changed'; id: string; text: string }

export type RowView = QuestionRow | ChangedRow

export type EmailView = {
  id: string
  from: string
  details: string
  recipients: string
  sentOn: string
  isOutside: boolean
  body: MarkedText
}

export type ActionView = { label: string; action: QuestionAction }

export type ActionsView = { hint: string; main: ActionView & { isStrong: boolean }; others: ActionView[] }

export type ConversationView = {
  showLabel: string
  hideLabel: string
  subject: MarkedText
  emails: EmailView[]
  isOpenAtFirst: boolean
}

export type QuestionView = {
  id: string
  wait: string | null
  title: string
  details: string
  warning: Note | null
  email: EmailView | null
  prepared: PreparedView | null
  conversation: ConversationView
  actions: ActionsView | null
}

export type EmptyView = { text: string; action: { label: string; place: Partial<Place> } | null }

export type PageView = {
  tabTitle: string
  title: string
  summary: string
  views: ViewChoice[]
  projects: ProjectChoice[]
  notes: Note[]
  footer: string[]
  steps: StepChoice[]
  rows: RowView[]
  empty: EmptyView | null
  question: QuestionView | null
  notice: { text: string } | null
}

export const LOADING: Note = {
  title: 'Checking the emails',
  text: 'This can take a minute. The list opens by itself.',
}

export const LOADING_FAILED: Note = {
  title: 'The list did not load',
  text: 'Make sure that “npm start” is still running in the terminal, then try again.',
}

const NOT_SAVED: Note = {
  title: 'Your choices are not saved',
  text: 'This browser blocks saving, so they are lost when you close the page.',
}

const PAGE_NAME = 'Open requests'
const NEVER_SENDS_EMAIL = 'This app never sends email. You copy the message and send it from your own mail.'
const CHECK_THIS = 'Check this'
const COULD_NOT_BE_CHECKED = 'Could not be checked'

const VIEW_LABELS: Record<ViewName, string> = {
  open: 'Open',
  waiting: 'Waiting on someone',
  cleared: 'Cleared',
  'not-checked': COULD_NOT_BE_CHECKED,
}

const STEP_LABELS: Record<StepFilter, string> = {
  all: 'All',
  reply: 'Reply ready',
  ask: 'Ask first',
  nothing: 'Nothing prepared',
}

const NOTHING_FOR_STEP: Record<PreparedStep, string> = {
  reply: 'No reply is ready here.',
  ask: 'There is no question here where you must ask someone first.',
  nothing: 'Every question here has something prepared.',
}

const hasAnyDraft = (drafts: PageDrafts): boolean => drafts.outcome === 'read' && drafts.drafts.length > 0

const longestWait = (items: ListItem[]): number =>
  items.reduce((longest, { daysWaiting }) => Math.max(longest, daysWaiting), 0)

const describePlace = (project: string): string => (project === UNSORTED ? 'in unsorted emails' : `in ${project}`)

const addPlace = (text: string, project: string | null): string =>
  project === null ? text : `${text} ${describePlace(project)}`

const countAt = (material: PageMaterial, { marks }: PageState, place: Place): number =>
  place.view === 'not-checked' ? material.list.notChecked.length : questionsAt(material, marks, place).length

const viewViews = (material: PageMaterial, state: PageState): ViewChoice[] => {
  const views: ViewName[] = ['open', 'waiting', 'cleared']
  const shownViews: ViewName[] = material.list.notChecked.length > 0 ? [...views, 'not-checked'] : views
  const choices = shownViews.map((view) => ({
    view,
    label: VIEW_LABELS[view],
    count: countAt(material, state, { view, project: state.project, step: 'all' }),
    isSelected: view === state.view,
  }))
  const hasOnlyOpenQuestions = choices.every(({ view, count }) => view === 'open' || count === 0)
  return state.view === 'open' && hasOnlyOpenQuestions ? [] : choices
}

const viewProjects = (material: PageMaterial, state: PageState): ProjectChoice[] => {
  const projects = [...new Set(material.list.items.map(({ project }) => project))].toSorted(
    (first, second) =>
      Number(first === UNSORTED) - Number(second === UNSORTED) || first.localeCompare(second, 'en', { numeric: true }),
  )
  if (projects.length < 2) return []
  return [null, ...projects].map((project) => ({
    project,
    label: project ?? 'All projects',
    count: countAt(material, state, { view: 'open', project, step: 'all' }),
    isSelected: project === state.project,
  }))
}

const viewSteps = (material: PageMaterial, state: PageState): StepChoice[] => {
  const { drafts } = material
  const { view, project } = state
  if (view !== 'open' || !hasAnyDraft(drafts) || countAt(material, state, { view, project, step: 'all' }) === 0) return []
  return (['all', ...PREPARED_STEPS] as const).map((step) => ({
    step,
    label: STEP_LABELS[step],
    count: countAt(material, state, { view, project, step }),
    isSelected: step === state.step,
  }))
}

const isFromToday = ({ daysWaiting }: ListItem): boolean => daysWaiting < 1

const viewWait = (item: ListItem): NonNullable<QuestionRow['wait']> =>
  isFromToday(item)
    ? { amount: 'New', unit: 'today' }
    : { amount: String(item.daysWaiting), unit: item.daysWaiting === 1 ? 'day' : 'days' }

const shareOfLongestWait = (item: ListItem, items: ListItem[]): number =>
  isFromToday(item) ? 0 : item.daysWaiting / longestWait(items)

const viewStatus = (item: ListItem, mark: Mark | undefined, drafts: PageDrafts): RowStatus | null => {
  if (mark) return { kind: mark.kind === 'waiting' ? 'waiting' : 'cleared', label: describeMark(mark) }
  if (!hasAnyDraft(drafts)) return null
  const step = preparedStepOf(drafts, item.id)
  return { kind: step, label: STEP_LABELS[step] }
}

const labelRow = (row: Omit<QuestionRow, 'label'>): QuestionRow => ({
  ...row,
  label: [row.wait ? `${row.wait.amount} ${row.wait.unit}` : '', row.question, row.person, row.status?.label ?? '', row.note]
    .filter((text) => text !== '')
    .map(endWithFullStop)
    .join(' '),
})

const describePerson = ({ askedBy, project }: ListItem): string => joinDetails(askedBy, project)

const viewQuestionRow = (
  item: ListItem,
  { list, drafts }: PageMaterial,
  { marks, selectedId }: PageState,
): QuestionRow =>
  labelRow({
    kind: 'question',
    id: item.id,
    wait: viewWait(item),
    waitShare: shareOfLongestWait(item, list.items),
    question: onOneLine(item.quote),
    person: describePerson(item),
    status: viewStatus(item, marks[item.id], drafts),
    note: item.needsPersonToCheck ? CHECK_THIS : '',
    isSelected: item.id === selectedId,
  })

const viewUncheckedRows = ({ notChecked, threads }: PageList, { selectedId }: PageState): QuestionRow[] =>
  notChecked.map(({ threadId, subject }) =>
    labelRow({
      kind: 'question',
      id: threadId,
      wait: null,
      waitShare: 0,
      question: subject,
      person: threads.find(({ id }) => id === threadId)?.emails[0]?.from.name ?? '',
      status: { kind: 'check', label: COULD_NOT_BE_CHECKED },
      note: '',
      isSelected: threadId === selectedId,
    }),
  )

const describeChange = (mark: Mark | undefined): string => {
  switch (mark?.kind) {
    case undefined:
      return 'Back on the open list'
    case 'answered':
      return 'Marked as replied'
    case 'waiting':
      return 'Marked as asked'
    case 'not-a-question':
      return 'Marked as not a question'
    case 'no-reply-needed':
      return 'Marked as no reply needed'
  }
}

const viewChangedRow = ({ list }: PageMaterial, { lastChange, marks }: PageState): ChangedRow | null => {
  const item = list.items.find(({ id }) => id === lastChange?.itemId)
  return item
    ? { kind: 'changed', id: item.id, text: `${describeChange(marks[item.id])}: ${describePerson(item)}` }
    : null
}

const viewRows = (material: PageMaterial, state: PageState): RowView[] => {
  if (state.view === 'not-checked') return viewUncheckedRows(material.list, state)
  const rows: RowView[] = questionsAt(material, state.marks, state).map((item) => viewQuestionRow(item, material, state))
  const changedRow = viewChangedRow(material, state)
  if (!changedRow || rows.some(({ id }) => id === changedRow.id)) return rows
  const oldPosition = rowIdsBeforeLastChange(material, state).indexOf(changedRow.id)
  return oldPosition < 0 ? rows : rows.toSpliced(oldPosition, 0, changedRow)
}

const describeNothingOpen = ({ items, notChecked, threadCount }: PageList, project: string | null): string => {
  if (items.length > 0) return addPlace('Nothing is left to answer', project)
  return threadCount > 0 && notChecked.length === threadCount
    ? 'The emails could not be checked'
    : 'No open questions were found'
}

const describeSummary = (list: PageList, amount: number, { view, project }: PageState): string => {
  const questions = countOf(amount, 'question is', 'questions are')
  switch (view) {
    case 'open':
      return amount === 0 ? describeNothingOpen(list, project) : addPlace(`${questions} waiting`, project)
    case 'waiting':
      return addPlace(amount === 0 ? 'No question is waiting on someone' : `${questions} waiting on someone`, project)
    case 'cleared':
      return addPlace(amount === 0 ? 'No question is cleared' : `${questions} cleared`, project)
    case 'not-checked':
      return `${countOf(list.notChecked.length, 'thread')} could not be checked`
  }
}

type CountEverywhere = (view: ViewName) => number

const describeNothingLeft = ({ threadCount, notChecked }: PageList, countEverywhere: CountEverywhere): EmptyView => {
  const waiting = countEverywhere('waiting')
  const cleared = countEverywhere('cleared')
  if (notChecked.length > 0)
    return {
      text: `${countOf(notChecked.length, 'thread')} could not be checked. There may be open questions in ${notChecked.length === 1 ? 'it' : 'them'}.`,
      action: { label: 'Read what could not be checked', place: { view: 'not-checked' } },
    }
  if (waiting > 0)
    return {
      text: `${countOf(waiting, 'question is', 'questions are')} waiting on someone. Ask again if the answer takes too long.`,
      action: { label: 'Show who we are waiting for', place: { view: 'waiting', project: null } },
    }
  if (cleared > 0)
    return {
      text: `You cleared ${countOf(cleared, 'question')}. If that was a mistake, you can put ${cleared === 1 ? 'it' : 'them'} back.`,
      action: { label: 'Show cleared questions', place: { view: 'cleared', project: null } },
    }
  return { text: `${countOf(threadCount, 'thread was', 'threads were')} checked. You have nothing to do here.`, action: null }
}

const SHOW_ALL_PROJECTS = { label: 'Show all projects', place: { project: null, step: 'all' } } as const

const describeEmptyOpen = (
  material: PageMaterial,
  openHere: number,
  { step }: PageState,
  countEverywhere: CountEverywhere,
): EmptyView => {
  if (openHere > 0 && step !== 'all')
    return {
      text: `${NOTHING_FOR_STEP[step]} There ${openHere === 1 ? 'is' : 'are'} still ${countOf(openHere, 'open question')} without this filter.`,
      action: { label: 'Show all open questions', place: { step: 'all' } },
    }
  const openElsewhere = countEverywhere('open')
  return openElsewhere > 0
    ? { text: `Other projects still have ${countOf(openElsewhere, 'open question')}.`, action: SHOW_ALL_PROJECTS }
    : describeNothingLeft(material.list, countEverywhere)
}

const HOW_QUESTIONS_MOVE_HERE: Record<Exclude<ViewName, 'open'>, string> = {
  waiting: 'Questions that you mark as asked move here. They stay until you have the answer.',
  cleared: 'Questions that you mark as replied, no reply needed or not a question move here. You can put them back.',
  'not-checked': 'Every thread was checked.',
}

const viewEmpty = (material: PageMaterial, state: PageState, itemsHere: ListItem[]): EmptyView => {
  const { view } = state
  const countEverywhere: CountEverywhere = (counted) =>
    countAt(material, state, { view: counted, project: null, step: 'all' })
  if (view === 'open') return describeEmptyOpen(material, itemsHere.length, state, countEverywhere)
  const countInAllProjects = countEverywhere(view)
  if (countInAllProjects > 0)
    return { text: `Other projects have ${countOf(countInAllProjects, 'question')} here.`, action: SHOW_ALL_PROJECTS }
  const showOpen = { label: 'Show open questions', place: { view: 'open' } } as const
  return { text: HOW_QUESTIONS_MOVE_HERE[view], action: countEverywhere('open') > 0 ? showOpen : null }
}

const nameList = (people: Person[]): string => people.map(({ name }) => name).join(', ')

const viewEmail = (email: Email, item: ListItem | undefined, drafts: PageDrafts): EmailView => {
  const { name, address } = email.from
  return {
    id: email.id,
    from: name,
    details: joinDetails(findRoleOnPage(drafts, address), address),
    recipients: `To ${nameList(email.to)}${email.cc.length > 0 ? `, copied ${nameList(email.cc)}` : ''}`,
    sentOn: formatFullDay(email.sentAt),
    isOutside: isOutside(email.from),
    body: splitAtQuote(email.body, item?.emailId === email.id ? item.quote : ''),
  }
}

const viewSubject = ({ id, emails: [firstEmail] }: Thread, item: ListItem | undefined): MarkedText => {
  const subject = firstEmail?.subject ?? id
  const isAskedInFirstEmail = item !== undefined && item.emailId === firstEmail?.id
  const isMarkedInBody = isAskedInFirstEmail && splitAtQuote(firstEmail.body, item.quote).question !== ''
  return splitAtQuote(subject, isAskedInFirstEmail && !isMarkedInBody ? item.quote : '')
}

const viewConversation = (thread: Thread, item: ListItem | undefined, drafts: PageDrafts): ConversationView => {
  const wholeConversation = `the whole conversation (${countOf(thread.emails.length, 'email')})`
  return {
    showLabel: `Show ${wholeConversation}`,
    hideLabel: `Hide ${wholeConversation}`,
    subject: viewSubject(thread, item),
    emails: thread.emails.map((email) => viewEmail(email, item, drafts)),
    isOpenAtFirst: item === undefined,
  }
}

const describeWarning = ({ quote, needsPersonToCheck, isConfirmed }: ListItem): Note | null => {
  if (!needsPersonToCheck) return null
  return {
    title: CHECK_THIS,
    text: isConfirmed
      ? 'It is not clear if this was answered. Read the replies and decide.'
      : `The email does not contain ${quoted(quote)} in these exact words. Read the emails to see what was really asked.`,
  }
}

const MARK_AS_REPLIED: ActionView = { label: 'Mark as replied', action: { kind: 'mark', mark: { kind: 'answered' } } }
const NO_REPLY_NEEDED: ActionView = {
  label: 'No reply needed',
  action: { kind: 'mark', mark: { kind: 'no-reply-needed' } },
}
const NOT_A_QUESTION: ActionView = { label: 'Not a question', action: { kind: 'mark', mark: { kind: 'not-a-question' } } }
const PUT_BACK: ActionView = { label: 'Put back', action: { kind: 'put-back' } }

const viewActions = (mark: Mark | undefined, draft: PageDraft | undefined): ActionsView => {
  const others = [NO_REPLY_NEEDED, NOT_A_QUESTION]
  const replied = { ...MARK_AS_REPLIED, isStrong: false }
  if (mark?.kind === 'waiting')
    return { hint: 'Finished with this question?', main: replied, others: [...others, PUT_BACK] }
  if (mark) return { hint: 'Is this question still open?', main: { ...PUT_BACK, isStrong: false }, others: [] }
  if (!draft || draft.nextStep === 'person')
    return { hint: 'Reply in your mail, then mark it here.', main: { ...replied, isStrong: true }, others }
  const helperName = readPersonName(findHelper(draft)?.name ?? '')
  if (helperName === null) return { hint: 'Copy it, send it from your mail, then mark it here.', main: replied, others }
  return {
    hint: 'Copy both, send them from your mail, then mark it here.',
    main: {
      label: 'Mark as asked',
      action: { kind: 'mark', mark: { kind: 'waiting', on: helperName } },
      isStrong: false,
    },
    others,
  }
}

const describeWait = (item: ListItem, openItems: ListItem[]): string => {
  if (isFromToday(item)) return 'New today'
  const days = countOf(item.daysWaiting, 'day')
  return item.daysWaiting === longestWait(openItems) ? `Waiting longest: ${days}` : `Waiting ${days}`
}

const describeAsking = ({ project }: ListItem, email: Email | undefined): string =>
  joinDetails(
    project === UNSORTED ? 'Unsorted emails' : project,
    email ? `asked on ${formatDayWithWeekday(email.sentAt)}` : null,
  )

const viewQuestion = (
  item: ListItem,
  thread: Thread,
  material: PageMaterial,
  { marks, copyResults }: PageState,
): QuestionView => {
  const { drafts } = material
  const mark = marks[item.id]
  const draft = findDraft(drafts, item.id)
  const email = thread.emails.find(({ id }) => id === item.emailId)
  const openItems = questionsAt(material, marks, { view: 'open', project: null, step: 'all' })
  return {
    id: item.id,
    wait: mark ? describeMark(mark) : describeWait(item, openItems),
    title: item.askedBy,
    details: describeAsking(item, email),
    warning: describeWarning(item),
    email: email ? viewEmail(email, item, drafts) : null,
    prepared: viewPrepared(draft, { name: item.askedBy, address: email?.from.address ?? '' }, copyResults),
    conversation: viewConversation(thread, item, drafts),
    actions: viewActions(mark, draft),
  }
}

const viewUncheckedThread = (thread: Thread, reason: string, drafts: PageDrafts): QuestionView => ({
  id: thread.id,
  wait: null,
  title: thread.emails[0]?.subject ?? thread.id,
  details: '',
  warning: {
    title: COULD_NOT_BE_CHECKED,
    text: `Any question in this thread is missing from the list, so please read it yourself. It stays on the page until a new check works. Reason: ${endWithFullStop(reason)}`,
  },
  email: null,
  prepared: null,
  conversation: viewConversation(thread, undefined, drafts),
  actions: null,
})

const viewSelected = (material: PageMaterial, state: PageState): QuestionView | null => {
  const { list, drafts } = material
  const item = list.items.find(({ id }) => id === state.selectedId)
  const unchecked = list.notChecked.find(({ threadId }) => threadId === state.selectedId)
  const thread = list.threads.find(({ id }) => id === (item?.threadId ?? unchecked?.threadId))
  if (!thread) return null
  if (item) return viewQuestion(item, thread, material, state)
  return unchecked ? viewUncheckedThread(thread, unchecked.reason, drafts) : null
}

const startWithCapital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

const viewFooter = ({ mailboxName, threadCount, checkedAt, finder }: PageList): string[] => [
  NEVER_SENDS_EMAIL,
  `${startWithCapital(mailboxName)}: ${countOf(threadCount, 'thread')}, as of ${formatDay(checkedAt)}.`,
  `Questions found by: ${finder.name}. ${finder.note}`,
]

const viewNotes = ({ list, drafts }: PageMaterial, isSaved: boolean): Note[] => {
  const draftsNote = list.items.length > 0 && !list.isOwnMail ? viewDraftsNote(drafts) : null
  return [...(draftsNote ? [draftsNote] : []), ...(isSaved ? [] : [NOT_SAVED])]
}

export const viewPage = (material: PageMaterial, state: PageState, isSaved = true): PageView => {
  const { list } = material
  const itemsHere = questionsAt(material, state.marks, { ...state, step: 'all' })
  const rows = viewRows(material, state)
  const changedRow = viewChangedRow(material, state)
  const openEverywhere = countAt(material, state, { view: 'open', project: null, step: 'all' })
  return {
    tabTitle: `${openEverywhere} open | ${PAGE_NAME}`,
    title: PAGE_NAME,
    summary: describeSummary(list, itemsHere.length, state),
    views: viewViews(material, state),
    projects: viewProjects(material, state),
    notes: viewNotes(material, isSaved),
    footer: viewFooter(list),
    steps: viewSteps(material, state),
    rows,
    empty: rows.length === 0 ? viewEmpty(material, state, itemsHere) : null,
    question: viewSelected(material, state),
    notice: changedRow ? { text: changedRow.text } : null,
  }
}
