import { CHECK_FOR_NEW_EMAIL, EARLIER_EMAILS, FIRST_FETCH_RUNS, type AccountView } from './accountView.ts'
import { NEXT_STEPS, type NextStep } from './draft.ts'
import {
  describeNextStep,
  viewDraft,
  viewDraftsNote,
  viewEarlierDraft,
  type DraftView,
  type Note,
} from './draftView.ts'
import { describeSource } from './finder.ts'
import { DAYS_OF_FETCHED_EMAILS } from './gmailFetch.ts'
import { splitAtQuote, type MarkedText } from './highlight.ts'
import { entriesOf, isQuestion, UNSORTED, type ListEntry, type ListItem, type UncheckedThread } from './list.ts'
import { isOutside, type Email, type Person, type Thread } from './mail.ts'
import { describeChangeOfOthers, describeMarkConflict, NEVER_MARKED, type SavedMark } from './markChange.ts'
import { describeMark, readPersonName, type Mark } from './marks.ts'
import { findDraft, findHelper, findRoleOnPage, type PageDraft, type PageDrafts } from './pageDrafts.ts'
import { EMAILS_MISSING } from './localServer.ts'
import type { ServerAnswer } from './markMessages.ts'
import { describeKeptEmails } from './oldEmails.ts'
import type { PageList } from './pageList.ts'
import { findChangeTime, hasUnsavedChange } from './pageMarks.ts'
import {
  entriesAt,
  findEntries,
  findNewQuestions,
  questionsAt,
  type PageContext,
  type PageState,
  type ListPart,
  type Place,
  type QuestionAction,
  type StepFilter,
  type ViewName,
} from './pageState.ts'
import {
  countOf,
  describeSince,
  describeWhen,
  endWithFullStop,
  formatDay,
  formatFullDay,
  isYesterday,
  joinDetails,
  onOneLine,
  quoted,
  startWithCapital,
  TRY_AGAIN_OR_TELL,
  type Clock,
} from './wording.ts'

export type PageMaterial = PageContext & Clock & { list: PageList }

type ChangeTime = { at: string; clock: Clock }

type Choice = { label: string; count: number; isSelected: boolean }

export type ViewChoice = Choice & { view: ViewName }

export type StepChoice = Choice & { step: StepFilter }

export type ProjectChoice = Choice & { project: string | null }

export type Sign = { kind: NextStep | 'check' | 'waiting' | 'cleared'; text: string }

export type RowView = {
  id: string
  person: string
  project: string
  wait: string
  isLongWait: boolean
  text: string
  signs: Sign[]
  label: string
  isSelected: boolean
}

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

export type ActionsView = { hint: string; main: ActionView; others: ActionView[] }

export type OtherQuestionsView = { title: string; questions: { id: string; text: string }[] }

export type QuestionView = {
  id: string
  asker: { name: string; details: string } | null
  title: string
  status: string | null
  changeOfOthers: string | null
  warning: Note | null
  nextStep: DraftView | null
  missingDraft: Note | null
  conversation: {
    title: string
    subject: MarkedText
    otherQuestions: OtherQuestionsView | null
    emails: EmailView[]
  }
  isMarkedInEmail: boolean
  actions: ActionsView | null
  naming: { label: string; name: string; suggestions: string[]; problem: string | null } | null
}

export type EmptyAction = { label: string; place: Partial<Place>; isQuiet?: true } | { label: string; fetches: true }

export type EmptyView = { text: string; action: EmptyAction | null }

export type ConflictView = { title: string; mine: string; question: string }

export type SearchView = { text: string; result: string | null }

export type PageView = {
  tabTitle: string
  views: ViewChoice[]
  projects: ProjectChoice[]
  origin: Note[]
  notes: Note[]
  newQuestions: string | null
  problems: Note[]
  title: string
  detail: string
  search: SearchView | null
  steps: StepChoice[]
  rows: RowView[]
  empty: EmptyView | null
  question: QuestionView | null
  notice: { change: string; question: string; changesToUndo: string | null } | null
  conflict: ConflictView | null
}

export const LOADING: Note = {
  title: 'Checking the emails',
  text: 'This can take a minute. The list opens by itself.',
}

const LIST_NOT_LOADED = 'The list did not load'
const NEW_LIST_NOT_LOADED = 'The new list did not load'

export const SERVER_NOT_REACHED: Note = {
  title: LIST_NOT_LOADED,
  text: `The page cannot reach its server. ${TRY_AGAIN_OR_TELL}.`,
}

const HELP_WITHOUT_SIGN_IN = 'Did you start this page yourself? Then “vp run start” must still run in the terminal.'

export type ListProblemView = Note & { action: 'try-again' | 'fetch-emails' | null; help: string | null }

const describeWhyNotLoaded = ({ status, text }: ServerAnswer): string => {
  if (status === EMAILS_MISSING && text) return endWithFullStop(text)
  return status === null ? SERVER_NOT_REACHED.text : `The server could not answer. ${TRY_AGAIN_OR_TELL}.`
}

export const describeListProblem = (
  answer: ServerAnswer,
  { account, hasList }: { account: Pick<AccountView, 'canFetch' | 'isFetching'> | null; hasList: boolean },
): ListProblemView => {
  const isMissingEmails = answer.status === EMAILS_MISSING
  if (isMissingEmails && account?.isFetching && !hasList) return { ...FIRST_FETCH_RUNS, action: null, help: null }
  const reason = describeWhyNotLoaded(answer)
  return {
    title: hasList ? NEW_LIST_NOT_LOADED : LIST_NOT_LOADED,
    text: hasList ? `${reason} ${EARLIER_EMAILS}` : reason,
    action: isMissingEmails ? (account?.canFetch ? 'fetch-emails' : null) : 'try-again',
    help: account === null ? HELP_WITHOUT_SIGN_IN : null,
  }
}

const PROJECT_NOT_SAVED: Note = {
  title: 'The chosen project is not saved',
  text: 'This browser blocks saving, so the page shows all projects when you open it again.',
}

const describeFailedSave = (reason: string): Note => ({
  title: 'Your choices are not saved',
  text: `Your last choices are not saved yet. Keep this page open and try again. ${endWithFullStop(reason)}`,
})

const describeMissingMarks = (reason: string): Note => ({
  title: 'The saved choices could not be read',
  text: `${endWithFullStop(reason)} A question that is already answered can look open here.`,
})

const NO_REPLY_PREPARED: Note = {
  title: 'No reply is prepared for this question',
  text: 'Read the emails and answer it yourself.',
}

export const PAGE_NAME = 'Open requests'
const LONG_WAIT_DAYS = 14
const CHECK_THIS = 'Check this'
const COULD_NOT_BE_CHECKED = 'Could not be checked'
const READ = 'Read'

const ALL_VIEWS: ViewName[] = ['open', 'waiting', 'cleared', 'not-checked']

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
  person: 'You decide',
}

const NOTHING_FOR_STEP: Record<NextStep, string> = {
  reply: 'No reply is ready here.',
  ask: 'There is no question here where you must ask someone first.',
  person: 'There is no question here that you must decide.',
}

const writeTitle = (quote: string): string => startWithCapital(onOneLine(quote))

const hasAnyDraft = (drafts: PageDrafts): boolean => drafts.outcome === 'read' && drafts.drafts.length > 0

const longestWait = (items: ListItem[]): number =>
  items.reduce((longest, { daysWaiting }) => Math.max(longest, daysWaiting), 0)

const describePlace = (project: string): string => (project === UNSORTED ? 'in unsorted emails' : `in ${project}`)

const hasKnownProject = ({ items }: PageList): boolean => items.some(({ project }) => project !== UNSORTED)

const subjectOf = (threads: Thread[], threadId: string): string =>
  threads.find(({ id }) => id === threadId)?.emails[0]?.subject ?? threadId

const addPlace = (text: string, project: string | null): string =>
  project === null ? text : `${text} ${describePlace(project)}`

const countAt = (material: PageMaterial, state: PageState, place: ListPart): number =>
  entriesAt(material, state, place).length

const viewViews = (material: PageMaterial, state: PageState): ViewChoice[] => {
  const shownViews = ALL_VIEWS.filter((view) => view !== 'not-checked' || material.list.notChecked.length > 0)
  return shownViews.map((view) => ({
    view,
    label: VIEW_LABELS[view],
    count: countAt(material, state, { view, project: state.project, step: 'all' }),
    isSelected: view === state.view,
  }))
}

const viewProjects = (material: PageMaterial, state: PageState): ProjectChoice[] => {
  const projects = [...new Set(material.list.items.map(({ project }) => project))].toSorted(
    (first, second) =>
      Number(first === UNSORTED) - Number(second === UNSORTED) || first.localeCompare(second, 'en', { numeric: true }),
  )
  if (projects.length < 2) return []
  const view = state.view === 'not-checked' ? 'open' : state.view
  return [null, ...projects].map((project) => ({
    project,
    label: project ?? 'All projects',
    count: countAt(material, state, { view, project, step: 'all' }),
    isSelected: project === state.project,
  }))
}

const viewSteps = (material: PageMaterial, state: PageState): StepChoice[] => {
  const { drafts } = material
  const { view, project } = state
  if (view !== 'open' || !hasAnyDraft(drafts) || countAt(material, state, { view, project, step: 'all' }) === 0)
    return []
  return (['all', ...NEXT_STEPS] as const).map((step) => ({
    step,
    label: STEP_LABELS[step],
    count: countAt(material, state, { view, project, step }),
    isSelected: step === state.step,
  }))
}

const changeTimeOf = (clock: PageMaterial, state: PageState, itemId: string): ChangeTime => ({
  at: findChangeTime(state, itemId) ?? clock.now.toISOString(),
  clock,
})

const describeMarkWithDay = (mark: Mark, { at, clock }: ChangeTime): string =>
  mark.kind === 'waiting' ? `${describeMark(mark)} ${describeSince(at, clock)}` : describeMark(mark)

type RowMaterial = { mark: Mark | undefined; draft: PageDraft | undefined; changeTime: ChangeTime }

const signsOf = (item: ListItem, { mark, draft, changeTime }: RowMaterial): Sign[] => {
  const check: Sign[] = item.needsPersonToCheck ? [{ kind: 'check', text: CHECK_THIS }] : []
  if (mark)
    return [
      { kind: mark.kind === 'waiting' ? 'waiting' : 'cleared', text: describeMarkWithDay(mark, changeTime) },
      ...check,
    ]
  return draft ? [{ kind: draft.nextStep, text: describeNextStep(draft) }, ...check] : check
}

type UnlabelledRow = Omit<RowView, 'label'>

const labelRow = (row: UnlabelledRow): RowView => ({
  ...row,
  label: [joinDetails(row.person, row.project, row.wait), row.text, ...row.signs.map(({ text }) => text)]
    .filter((text) => text !== '')
    .map(endWithFullStop)
    .join(' '),
})

const describeClearedDay = ({ at, clock }: ChangeTime): string => `Cleared ${describeWhen(at, clock)}`

const isAskedYesterday = (item: ListItem, { list, timeZone }: PageMaterial): boolean => {
  const email = list.threads.find(({ id }) => id === item.threadId)?.emails.find(({ id }) => id === item.emailId)
  return email !== undefined && isYesterday(email.sentAt, { now: new Date(list.checkedAt), timeZone })
}

const nameOldestDay = (items: ListItem[], material: PageMaterial): 'today' | 'yesterday' =>
  items.some((item) => isAskedYesterday(item, material)) ? 'yesterday' : 'today'

const describeWait = (item: ListItem, material: PageMaterial): string =>
  item.daysWaiting < 1 ? startWithCapital(nameOldestDay([item], material)) : countOf(item.daysWaiting, 'day')

const viewQuestionRow = (item: ListItem, material: PageMaterial, state: PageState): UnlabelledRow => {
  const { list, drafts } = material
  const { marks, selectedId, view } = state
  const isCleared = view === 'cleared'
  const changeTime = changeTimeOf(material, state, item.id)
  return {
    id: item.id,
    person: item.askedBy,
    project: hasKnownProject(list) ? item.project : subjectOf(list.threads, item.threadId),
    wait: isCleared ? describeClearedDay(changeTime) : describeWait(item, material),
    isLongWait: !isCleared && item.daysWaiting >= LONG_WAIT_DAYS,
    text: writeTitle(item.quote),
    signs: signsOf(item, { mark: marks[item.id], draft: findDraft(drafts, item.id), changeTime }),
    isSelected: item.id === selectedId,
  }
}

const viewUncheckedRow = (
  { id, threadId, subject, reason }: UncheckedThread,
  material: PageMaterial,
  state: PageState,
): UnlabelledRow => {
  const isRead = state.marks[id] !== undefined
  return {
    id,
    person: material.list.threads.find((thread) => thread.id === threadId)?.emails[0]?.from.name ?? '',
    project: '',
    wait: isRead ? describeClearedDay(changeTimeOf(material, state, id)) : '',
    isLongWait: false,
    text: subject,
    signs: [isRead ? { kind: 'cleared', text: READ } : { kind: 'check', text: `Reason: ${reason}` }],
    isSelected: id === state.selectedId,
  }
}

const viewRows = (material: PageMaterial, state: PageState): RowView[] =>
  findEntries(material, state, state)
    .map((entry) =>
      isQuestion(entry) ? viewQuestionRow(entry, material, state) : viewUncheckedRow(entry, material, state),
    )
    .map(labelRow)

const countPeople = (items: ListItem[], threads: Thread[]): number => {
  const emails = new Map(threads.flatMap((thread) => thread.emails).map((email) => [email.id, email]))
  return new Set(items.map(({ emailId, askedBy }) => emails.get(emailId)?.from.address.toLowerCase() ?? askedBy)).size
}

const describeWaits = (items: ListItem[], material: PageMaterial): string => {
  const questions = countOf(items.length, 'question')
  const days = longestWait(items)
  if (days < 1) {
    const day = nameOldestDay(items, material)
    return items.length === 1 || day === 'today'
      ? `${questions} from ${day}`
      : `${questions}, longest wait since ${day}`
  }
  return items.length === 1
    ? `${questions}, waiting for ${countOf(days, 'day')}`
    : `${questions}, longest wait ${countOf(days, 'day')}`
}

const describeMissingDrafts = (items: ListItem[], drafts: PageDrafts): string => {
  const missing = items.filter(({ id }) => !findDraft(drafts, id)).length
  if (missing === 0 || items.length === 1 || !hasAnyDraft(drafts)) return ''
  return `${missing} ${missing === 1 ? 'has' : 'have'} no prepared reply.`
}

const describeOpenDetail = (items: ListItem[], material: PageMaterial): string => {
  const waits = describeWaits(items, material)
  const missingDrafts = describeMissingDrafts(items, material.drafts)
  return missingDrafts === '' ? waits : `${endWithFullStop(waits)} ${missingDrafts}`
}

const findEmptyLabel = ({ ownMail, threadCount }: PageList): string | null =>
  threadCount === 0 && ownMail?.leftOutCount === 0 && ownMail.withoutTextCount === 0 ? ownMail.label : null

const describeNothingOpen = (list: PageList, { marks }: PageState, project: string | null): string => {
  const { items, notChecked, threadCount } = list
  const emptyLabel = findEmptyLabel(list)
  if (emptyLabel !== null) return `No emails have the label ${quoted(emptyLabel)} yet`
  if (items.length > 0 || notChecked.some(({ id }) => marks[id])) return addPlace('Nothing is left to answer', project)
  return threadCount > 0 && notChecked.length === threadCount
    ? 'The emails could not be checked'
    : 'No open questions were found'
}

type Heading = { title: string; detail: string }

const describeCleared = (questionCount: number, conversationCount: number): string => {
  const counts = [
    ...(questionCount > 0 ? [countOf(questionCount, 'question')] : []),
    ...(conversationCount > 0 ? [countOf(conversationCount, 'conversation')] : []),
  ]
  return `${counts.join(' and ')} ${questionCount + conversationCount === 1 ? 'is' : 'are'} cleared`
}

const describeLongestWait = (items: ListItem[], material: PageMaterial): string => {
  const days = longestWait(items)
  if (days >= 1) return `Longest wait ${countOf(days, 'day')}`
  return nameOldestDay(items, material) === 'today' ? 'Asked today' : 'Longest wait since yesterday'
}

const describeHeading = (material: PageMaterial, entries: ListEntry[], state: PageState): Heading => {
  const { list } = material
  const { view } = state
  const project = hasKnownProject(list) ? state.project : null
  const items = entries.filter(isQuestion)
  const amount = entries.length
  switch (view) {
    case 'open':
      return amount === 0
        ? { title: describeNothingOpen(list, state, project), detail: '' }
        : {
            title: addPlace(`${countOf(countPeople(items, list.threads), 'person is', 'people are')} waiting`, project),
            detail: describeOpenDetail(items, material),
          }
    case 'waiting':
      return amount === 0
        ? { title: addPlace('No question is waiting on someone', project), detail: '' }
        : {
            title: addPlace(`${countOf(amount, 'question is', 'questions are')} waiting on someone`, project),
            detail: describeLongestWait(items, material),
          }
    case 'cleared':
      return amount === 0
        ? { title: addPlace('No question is cleared', project), detail: '' }
        : {
            title: addPlace(describeCleared(items.length, amount - items.length), project),
            detail: `You can put ${amount === 1 ? 'it' : 'them'} back.`,
          }
    case 'not-checked':
      return amount === 0
        ? { title: 'Nothing is left to read', detail: '' }
        : {
            title: `${countOf(amount, 'conversation')} could not be checked`,
            detail: 'There may be open questions in here. Please read the emails yourself.',
          }
  }
}

type CountEverywhere = (view: ViewName) => number

const NO_EMAIL_WITH_LABEL: EmptyView = {
  text: `In Gmail, give this label to the client emails you want to check. Only emails of the last ${DAYS_OF_FETCHED_EMAILS} days are read.`,
  action: { label: CHECK_FOR_NEW_EMAIL, fetches: true },
}

const describeNothingLeft = (list: PageList, countEverywhere: CountEverywhere): EmptyView => {
  if (findEmptyLabel(list) !== null) return NO_EMAIL_WITH_LABEL
  const unread = countEverywhere('not-checked')
  const waiting = countEverywhere('waiting')
  const cleared = countEverywhere('cleared')
  if (unread > 0)
    return {
      text: `${countOf(unread, 'conversation')} could not be checked. There may be open questions in ${unread === 1 ? 'it' : 'them'}.`,
      action: { label: 'Read what could not be checked', place: { view: 'not-checked' } },
    }
  if (waiting > 0)
    return {
      text: `${countOf(waiting, 'question is', 'questions are')} waiting on someone. Ask again if the answer takes too long.`,
      action: { label: 'Show who we are waiting for', place: { view: 'waiting', project: null } },
    }
  if (cleared > 0)
    return {
      text: 'Everything is answered. Nobody is waiting for you.',
      action: { label: 'Show cleared questions', place: { view: 'cleared', project: null }, isQuiet: true },
    }
  return {
    text: `${countOf(list.threadCount, 'conversation was', 'conversations were')} checked. You have nothing to do here.`,
    action: null,
  }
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

const HOW_QUESTIONS_MOVE_HERE: Record<'waiting' | 'cleared', string> = {
  waiting:
    'Do you need an answer from someone else first? Open the question and choose “Waiting on someone”. It then moves here.',
  cleared: 'Questions that you mark as “answered” or “not a question” move here. You can put them back.',
}

const describeEmptyView = ({ notChecked }: PageList, view: Exclude<ViewName, 'open'>): string => {
  if (view !== 'not-checked') return HOW_QUESTIONS_MOVE_HERE[view]
  return notChecked.length > 0
    ? 'You have read everything that could not be checked.'
    : 'Every conversation was checked.'
}

const viewEmpty = (material: PageMaterial, state: PageState, itemsHere: ListEntry[]): EmptyView => {
  const { view } = state
  const countEverywhere: CountEverywhere = (counted) =>
    countAt(material, state, { view: counted, project: null, step: 'all' })
  if (view === 'open') return describeEmptyOpen(material, itemsHere.length, state, countEverywhere)
  const countInAllProjects = countEverywhere(view)
  if (countInAllProjects > 0)
    return { text: `Other projects have ${countOf(countInAllProjects, 'question')} here.`, action: SHOW_ALL_PROJECTS }
  const showOpen = { label: 'Show open questions', place: { view: 'open' } } as const
  return { text: describeEmptyView(material.list, view), action: countEverywhere('open') > 0 ? showOpen : null }
}

const countMatches = (material: PageMaterial, state: PageState, place: Place): number =>
  findEntries(material, state, place).length

const describeMatchElsewhere = (material: PageMaterial, state: PageState): string | null => {
  const countIn = (view: ViewName): number =>
    countMatches(material, state, { view, project: null, step: 'all', search: state.search })
  const matchesHere = countIn(state.view)
  if (matchesHere > 0)
    return `Without the other filters there ${matchesHere === 1 ? 'is' : 'are'} ${countOf(matchesHere, 'match', 'matches')}.`
  const otherView = ALL_VIEWS.find((view) => countIn(view) > 0)
  return otherView ? `${quoted(VIEW_LABELS[otherView])} has ${countOf(countIn(otherView), 'match', 'matches')}.` : null
}

const viewNoMatch = (material: PageMaterial, state: PageState): EmptyView => {
  const nothing = `No question matches ${quoted(state.search.trim())}`
  const elsewhere = describeMatchElsewhere(material, state)
  return {
    text: elsewhere === null ? `${nothing}.` : `${nothing} here. ${elsewhere}`,
    action: { label: 'Clear the search', place: { search: '' } },
  }
}

const describeNoRows = (material: PageMaterial, state: PageState, itemsHere: ListEntry[]): EmptyView =>
  state.search.trim() !== '' && countAt(material, state, state) > 0
    ? viewNoMatch(material, state)
    : viewEmpty(material, state, itemsHere)

const viewSearch = (material: PageMaterial, state: PageState): SearchView | null => {
  const { search, view } = state
  if (search === '' && countAt(material, state, { ...state, step: 'all' }) === 0) return null
  if (search.trim() === '') return { text: search, result: null }
  const matches = countMatches(material, state, state)
  const result =
    view === 'not-checked'
      ? countOf(matches, 'conversation matches', 'conversations match')
      : countOf(matches, 'question matches', 'questions match')
  return { text: search, result: matches === 0 ? 'No question matches' : result }
}

const nameList = (people: Person[]): string => people.map(({ name }) => name).join(', ')

const viewEmail = (email: Email, item: ListItem | undefined, { drafts, timeZone }: PageMaterial): EmailView => {
  const { name, address } = email.from
  return {
    id: email.id,
    from: name,
    details: joinDetails(findRoleOnPage(drafts, email.from), address),
    recipients: `To ${nameList(email.to)}${email.cc.length > 0 ? `, copied ${nameList(email.cc)}` : ''}`,
    sentOn: formatFullDay(email.sentAt, timeZone),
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

const viewOtherQuestions = (item: ListItem, material: PageMaterial, state: PageState): OtherQuestionsView | null => {
  const others = questionsAt(material, state, { view: 'open', project: null, step: 'all' }).filter(
    ({ id, threadId }) => threadId === item.threadId && id !== item.id,
  )
  if (others.length === 0) return null
  return {
    title: `This conversation has ${countOf(others.length, 'more open question')}`,
    questions: others.map(({ id, quote }) => ({ id, text: writeTitle(quote) })),
  }
}

const viewConversation = (
  thread: Thread,
  item: ListItem | undefined,
  material: PageMaterial,
  state: PageState,
): QuestionView['conversation'] => ({
  title: `Email conversation (${thread.emails.length})`,
  subject: viewSubject(thread, item),
  otherQuestions: item ? viewOtherQuestions(item, material, state) : null,
  emails: thread.emails.map((email) => viewEmail(email, item, material)),
})

const describeWarning = ({ quote, needsPersonToCheck, isConfirmed }: ListItem): Note | null => {
  if (!needsPersonToCheck) return null
  return {
    title: CHECK_THIS,
    text: isConfirmed
      ? 'It is not clear if this was answered. Read the replies and decide.'
      : `The email does not contain ${quoted(quote)} in these exact words. Read the emails to see what was really asked.`,
  }
}

const MARK_AS_ANSWERED: ActionView = { label: 'Mark as answered', action: { kind: 'mark', mark: { kind: 'answered' } } }
const NOT_A_QUESTION: ActionView = {
  label: 'Not a question',
  action: { kind: 'mark', mark: { kind: 'not-a-question' } },
}
const PUT_BACK: ActionView = { label: 'Put back', action: { kind: 'put-back' } }

const namePerson = (label: string): ActionView => ({ label, action: { kind: 'name-person' } })

const WAITING_ON_SOMEONE = namePerson('Waiting on someone')

const viewActions = (mark: Mark | undefined, draft: PageDraft | undefined, isNaming: boolean): ActionsView => {
  const hint = 'Finished with this question?'
  if (mark?.kind === 'waiting')
    return { hint, main: MARK_AS_ANSWERED, others: [NOT_A_QUESTION, namePerson('Change the name'), PUT_BACK] }
  if (mark)
    return { hint: 'Is this question still open?', main: PUT_BACK, others: isNaming ? [WAITING_ON_SOMEONE] : [] }
  const helper = draft ? findHelper(draft) : undefined
  const helperName = readPersonName(helper?.name ?? '')
  if (helperName === null) return { hint, main: MARK_AS_ANSWERED, others: [NOT_A_QUESTION, WAITING_ON_SOMEONE] }
  const waitForHelper: Mark = { kind: 'waiting', on: helperName }
  return {
    hint: 'Did you send the messages?',
    main: { label: `Mark as waiting on ${helperName}`, action: { kind: 'mark', mark: waitForHelper } },
    others: [NOT_A_QUESTION, namePerson('Waiting on someone else'), MARK_AS_ANSWERED],
  }
}

const namePeopleIn = ({ emails }: Thread): string[] => {
  const people = emails.flatMap(({ from, to, cc }) => [from, ...to, ...cc])
  return [...new Set(people.filter(({ isOwn }) => !isOwn).map(({ name }) => name))]
}

const describeAsker = (item: ListItem, thread: Thread, material: PageMaterial): QuestionView['asker'] => {
  const { list, drafts } = material
  const asker = thread.emails.find(({ id }) => id === item.emailId)?.from
  const asked =
    item.daysWaiting < 1 ? `asked ${nameOldestDay([item], material)}` : `asked ${countOf(item.daysWaiting, 'day')} ago`
  const place = hasKnownProject(list) ? ` ${describePlace(item.project)}` : ''
  return {
    name: item.askedBy,
    details: joinDetails(asker ? findRoleOnPage(drafts, asker) : null, `${asked}${place}`),
  }
}

const isMarked = ({ subject, emails }: QuestionView['conversation']): boolean =>
  [subject, ...emails.map(({ body }) => body)].some(({ question }) => question !== '')

const viewQuestion = (item: ListItem, thread: Thread, material: PageMaterial, state: PageState): QuestionView => {
  const { drafts, timeZone } = material
  const { marks, isChangedByOthers, isNaming, isNameMissing, copyResults } = state
  const mark = marks[item.id]
  const draft = findDraft(drafts, item.id)
  const conversation = viewConversation(thread, item, material, state)
  const viewDraftNow = mark ? viewEarlierDraft : viewDraft
  return {
    id: item.id,
    asker: describeAsker(item, thread, material),
    title: writeTitle(item.quote),
    status: mark ? describeMarkWithDay(mark, changeTimeOf(material, state, item.id)) : null,
    changeOfOthers: isChangedByOthers ? describeChangeOfOthers(mark ?? null) : null,
    warning: describeWarning(item),
    nextStep: draft ? viewDraftNow(draft, drafts, copyResults, timeZone) : null,
    missingDraft: !draft && !mark && hasAnyDraft(drafts) ? NO_REPLY_PREPARED : null,
    conversation,
    isMarkedInEmail: isMarked(conversation),
    actions: viewActions(mark, draft, isNaming),
    naming: isNaming
      ? {
          label: 'Who are you waiting for?',
          name: mark?.kind === 'waiting' ? mark.on : '',
          suggestions: namePeopleIn(thread),
          problem: isNameMissing ? 'Write the name of the person.' : null,
        }
      : null,
  }
}

const I_HAVE_READ_IT: ActionView = {
  label: 'I have read it',
  action: { kind: 'mark', mark: { kind: 'no-reply-needed' } },
}

const READ_IT_YOURSELF = ` Please read the emails yourself, and choose ${quoted(I_HAVE_READ_IT.label)} when you are done.`

const viewActionsOfUnchecked = (isRead: boolean): ActionsView =>
  isRead
    ? { hint: 'Do you want to read it again?', main: PUT_BACK, others: [] }
    : { hint: 'Did you read the emails?', main: I_HAVE_READ_IT, others: [] }

const describeOthersOnUnchecked = (isRead: boolean): string =>
  `Somebody else ${isRead ? 'marked this as read' : 'put this back to be read'}`

const viewUncheckedThread = (
  { id, reason }: UncheckedThread,
  thread: Thread,
  material: PageMaterial,
  state: PageState,
): QuestionView => {
  const isRead = state.marks[id] !== undefined
  return {
    id,
    asker: null,
    title: thread.emails[0]?.subject ?? thread.id,
    status: isRead ? READ : null,
    changeOfOthers: state.isChangedByOthers ? describeOthersOnUnchecked(isRead) : null,
    warning: {
      title: COULD_NOT_BE_CHECKED,
      text: `Any question in this conversation is missing from the list.${isRead ? '' : READ_IT_YOURSELF} Reason: ${endWithFullStop(reason)}`,
    },
    nextStep: null,
    missingDraft: null,
    conversation: viewConversation(thread, undefined, material, state),
    isMarkedInEmail: false,
    actions: viewActionsOfUnchecked(isRead),
    naming: null,
  }
}

const viewSelected = (material: PageMaterial, state: PageState): QuestionView | null => {
  const { list } = material
  const entry = entriesOf(list).find(({ id }) => id === state.selectedId)
  const thread = list.threads.find(({ id }) => id === entry?.threadId)
  if (!entry || !thread) return null
  return isQuestion(entry)
    ? viewQuestion(entry, thread, material, state)
    : viewUncheckedThread(entry, thread, material, state)
}

const describeChange = (mark: Mark | undefined): string => {
  switch (mark?.kind) {
    case undefined:
      return 'Back on the open list'
    case 'waiting':
      return describeMark(mark)
    case 'answered':
      return 'Marked as answered'
    case 'not-a-question':
      return 'Marked as not a question'
    case 'no-reply-needed':
      return 'Marked as no reply needed'
  }
}

const describeChangeOfEntry = (entry: ListEntry, mark: Mark | undefined): string => {
  if (isQuestion(entry)) return describeChange(mark)
  return mark ? 'Marked as read' : `Back in ${quoted(COULD_NOT_BE_CHECKED)}`
}

const nameEntry = (entry: ListEntry): string => (isQuestion(entry) ? writeTitle(entry.quote) : entry.subject)

const viewNotice = (list: PageList, state: PageState): PageView['notice'] => {
  const { changes, marks, failedSave } = state
  const entry = entriesOf(list).find(({ id }) => id === changes.at(-1)?.itemId)
  if (!entry) return null
  const change = describeChangeOfEntry(entry, marks[entry.id])
  return {
    change: failedSave && hasUnsavedChange(state, [entry.id]) ? `${quoted(change)} is not saved yet` : change,
    question: nameEntry(entry),
    changesToUndo: changes.length > 1 ? `${changes.length} changes can be undone` : null,
  }
}

const describeDay = ({ ownMail, checkedAt }: PageList, timeZone: string): string =>
  ownMail?.fetchedAt
    ? `checked on ${formatDay(ownMail.fetchedAt, timeZone)}`
    : `as of ${formatDay(checkedAt, timeZone)}`

const describeWithoutText = ({ ownMail }: PageList): string => {
  const count = ownMail?.withoutTextCount ?? 0
  return count === 0 ? '' : ` ${countOf(count, 'email')} without readable text ${count === 1 ? 'is' : 'are'} left out.`
}

const describeKeeping = ({ ownMail }: PageList): string =>
  ownMail ? ` ${describeKeptEmails(ownMail.keepEmailsDays)}` : ''

const describeOrigin = ({ list, drafts, timeZone }: PageMaterial): Note[] => [
  {
    title: startWithCapital(list.mailboxName),
    text: `${countOf(list.threadCount, 'conversation')}, ${describeDay(list, timeZone)}.${describeWithoutText(list)}${describeKeeping(list)}`,
  },
  { title: `Questions found by: ${list.finder.name}`, text: describeSource(list.finder, hasAnyDraft(drafts)) },
]

const describeConflict = (entry: ListEntry, theirs: SavedMark): string =>
  isQuestion(entry) ? describeMarkConflict(theirs) : `${describeOthersOnUnchecked(theirs.mark !== null)} before you`

const describeOwnChoice = (entry: ListEntry, mine: Mark | null): string => {
  if (isQuestion(entry)) return mine ? describeMark(mine) : VIEW_LABELS.open
  return mine ? READ : COULD_NOT_BE_CHECKED
}

const viewConflict = (list: PageList, { conflicts: [conflict], savedMarks }: PageState): ConflictView | null => {
  const entry = entriesOf(list).find(({ id }) => id === conflict?.itemId)
  if (!conflict || !entry) return null
  return {
    title: describeConflict(entry, savedMarks[entry.id] ?? NEVER_MARKED),
    mine: `Your choice: ${describeOwnChoice(entry, conflict.mine)}`,
    question: nameEntry(entry),
  }
}

const viewProblems = (list: PageList, state: PageState): Note[] => {
  const { failedSave, marksProblem } = state
  const listedIds = entriesOf(list).map(({ id }) => id)
  return [
    ...(marksProblem === null ? [] : [describeMissingMarks(marksProblem)]),
    ...(failedSave && hasUnsavedChange(state, listedIds) ? [describeFailedSave(failedSave.reason)] : []),
  ]
}

const viewNotes = ({ list, drafts }: PageMaterial, isProjectSaved: boolean): Note[] => {
  const canPrepareDrafts = !list.ownMail
  const draftsNote =
    list.items.length > 0 && (canPrepareDrafts || drafts.outcome === 'broken') ? viewDraftsNote(drafts) : null
  return [...(draftsNote ? [draftsNote] : []), ...(isProjectSaved ? [] : [PROJECT_NOT_SAVED])]
}

const describeNewQuestions = (count: number): string | null =>
  count === 0 ? null : `${countOf(count, 'new question')} since you opened this page`

export const viewPage = (material: PageMaterial, state: PageState, isProjectSaved = true): PageView => {
  const { list } = material
  const itemsHere = entriesAt(material, state, { ...state, step: 'all' })
  const rows = viewRows(material, state)
  const openEverywhere = countAt(material, state, { view: 'open', project: null, step: 'all' })
  return {
    tabTitle: `${openEverywhere} open | ${PAGE_NAME}`,
    views: viewViews(material, state),
    projects: viewProjects(material, state),
    origin: describeOrigin(material),
    notes: viewNotes(material, isProjectSaved),
    newQuestions: describeNewQuestions(findNewQuestions(material, state).length),
    problems: viewProblems(list, state),
    ...describeHeading(material, itemsHere, state),
    search: viewSearch(material, state),
    steps: viewSteps(material, state),
    rows,
    empty: rows.length === 0 ? describeNoRows(material, state, itemsHere) : null,
    question: viewSelected(material, state),
    notice: viewNotice(list, state),
    conflict: viewConflict(list, state),
  }
}
