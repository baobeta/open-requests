import type { MailboxState } from './accountMessages.ts'
import type { AccountNote, AccountState } from './accountState.ts'
import type { Note } from './draftView.ts'
import { DAYS_OF_FETCHED_EMAILS, HIGHEST_THREAD_LIMIT } from './gmailFetch.ts'
import { LONGEST_SIGN_IN_IN_MINUTES, PERMISSIONS_AT_GOOGLE } from './gmailSignIn.ts'
import { SIGN_IN_AGAIN } from './personFetch.ts'
import { countOf, endWithFullStop, quoted } from './wording.ts'

export type AccountView = {
  personId: string
  address: string
  status: string
  isFetching: boolean
  isDeleting: boolean
  canFetch: boolean
  mustSignIn: boolean
  notes: AccountNote[]
}

export type ScreenView =
  | { screen: 'loading' | 'failed' }
  | { screen: 'sign-in'; about: string; notes: AccountNote[] }
  | { screen: 'before-first-fetch'; message: Note; account: AccountView }
  | { screen: 'list'; account: AccountView | null }

export const REFUSAL_IN_ADDRESS = 'sign-in'
export const PERMISSION_IN_ADDRESS = 'permission'

export const SIGN_IN_REFUSALS = {
  'refused-by-person': 'You refused the access to Gmail. Nothing was saved',
  'no-gmail-permission':
    'Google gave no permission to read Gmail. Nothing was saved. Sign in again and allow it, because the list is made from your emails',
  'no-lasting-permission': `Google sent no lasting permission. Remove this tool at ${PERMISSIONS_AT_GOOGLE}, then sign in again`,
  'not-on-the-list':
    'This Google account is not on the list of people who may sign in. Nothing was saved. Ask the person who runs this tool',
  'address-not-verified': 'Google has not verified the address of this account. Nothing was saved',
  'identity-not-accepted': 'Google did not confirm who you are. Nothing was saved. Sign in again',
  'other-sign-in': 'This answer does not belong to a sign-in that you started here. Nothing was saved. Sign in again',
  'too-late': `The sign-in took longer than ${LONGEST_SIGN_IN_IN_MINUTES} minutes. Nothing was saved. Sign in again`,
  'google-problem': 'Google stopped the sign-in. Nothing was saved. Try again later',
  'server-problem': 'You could not be signed in, because this tool has a problem. Try again later',
} as const

export type SignInRefusal = keyof typeof SIGN_IN_REFUSALS

const PERMISSION_AFTER_REFUSAL = {
  ended:
    'The permission that this tool had at Google has ended too, so new emails can only be fetched after you sign in again',
  stays: `The permission of this tool is still at Google. Remove it at ${PERMISSIONS_AT_GOOGLE}`,
} as const

export type PermissionAfterRefusal = keyof typeof PERMISSION_AFTER_REFUSAL

const isKnownIn = <Words extends object>(words: Words, code: string): code is keyof Words & string =>
  Object.hasOwn(words, code)

export const describeSignInRefusal = (code: string, permission = ''): string | null => {
  if (!isKnownIn(SIGN_IN_REFUSALS, code)) return null
  const reason = SIGN_IN_REFUSALS[code]
  return isKnownIn(PERMISSION_AFTER_REFUSAL, permission)
    ? `${endWithFullStop(reason)} ${PERMISSION_AFTER_REFUSAL[permission]}`
    : reason
}

const MINUTES_PER_HOUR = 60
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR
const MILLISECONDS_PER_MINUTE = 60_000
export const EARLIER_EMAILS = 'The list shows the emails from before.'

export const CHECK_FOR_NEW_EMAIL = 'Check for new email'
export const DELETE_AND_SIGN_OUT = 'Delete my emails and sign out'

export const FIRST_FETCH_RUNS: Note = {
  title: 'Your emails are being fetched',
  text: 'This can take a few minutes. The list opens by itself.',
}

const describeAge = (time: string, now: Date): string => {
  const minutes = Math.floor((now.getTime() - Date.parse(time)) / MILLISECONDS_PER_MINUTE)
  if (minutes < 1) return 'just now'
  if (minutes < MINUTES_PER_HOUR) return `${countOf(minutes, 'minute')} ago`
  return minutes < MINUTES_PER_DAY
    ? `${countOf(Math.floor(minutes / MINUTES_PER_HOUR), 'hour')} ago`
    : `${countOf(Math.floor(minutes / MINUTES_PER_DAY), 'day')} ago`
}

const describeStatus = ({ isFetching, fetchedAt }: MailboxState, now: Date): string => {
  if (isFetching) return 'Fetching your emails'
  return fetchedAt === null ? 'No emails fetched yet' : `Emails fetched ${describeAge(fetchedAt, now)}`
}

const describeMissingFirstFetch = ({ isFetching, needsSignIn, problem }: MailboxState): Note => {
  if (isFetching) return FIRST_FETCH_RUNS
  const reason = needsSignIn ? SIGN_IN_AGAIN : `Choose “${CHECK_FOR_NEW_EMAIL}” to fetch them`
  return { title: 'Your emails were not fetched', text: endWithFullStop(problem ?? reason) }
}

const describeMailboxNotes = ({ fetchedAt, needsSignIn, problem, hasMore, leftOutCount }: MailboxState): Note[] => {
  if (fetchedAt === null) return []
  const reason = problem ?? (needsSignIn ? SIGN_IN_AGAIN : null)
  const missing = [
    ...(hasMore
      ? [
          `Your label has more than ${HIGHEST_THREAD_LIMIT} threads of the last ${DAYS_OF_FETCHED_EMAILS} days. Only ${HIGHEST_THREAD_LIMIT} were fetched.`,
        ]
      : []),
    ...(leftOutCount > 0
      ? [`${countOf(leftOutCount, 'thread')} could not be read. “${CHECK_FOR_NEW_EMAIL}” tries again.`]
      : []),
  ]
  return [
    ...(reason === null
      ? []
      : [{ title: 'New emails cannot be fetched', text: `${endWithFullStop(reason)} ${EARLIER_EMAILS}` }]),
    ...(missing.length > 0 ? [{ title: 'Some emails are missing', text: missing.join(' ') }] : []),
  ]
}

const describeSignIn = (label: string): string =>
  `Sign in to see who is waiting for your answer. This tool only reads your Gmail, and only the emails with the label ${quoted(label)}.`

export const buildAccountView = ({ answer, isAnswered, isDeleting, message }: AccountState, now: Date): ScreenView => {
  if (answer === null) return { screen: isAnswered ? 'failed' : 'loading' }
  if (answer.outcome === 'no-sign-in-needed') return { screen: 'list', account: null }
  const messages = message === null ? [] : [{ ...message, text: endWithFullStop(message.text) }]
  if (answer.outcome === 'sign-in-needed')
    return { screen: 'sign-in', about: describeSignIn(answer.label), notes: messages }
  const { personId, address, mailbox } = answer
  const account: AccountView = {
    personId,
    address,
    status: describeStatus(mailbox, now),
    isFetching: mailbox.isFetching,
    isDeleting,
    canFetch: !mailbox.isFetching && !mailbox.needsSignIn,
    mustSignIn: mailbox.needsSignIn,
    notes: [...messages, ...describeMailboxNotes(mailbox)],
  }
  return mailbox.fetchedAt === null
    ? { screen: 'before-first-fetch', message: describeMissingFirstFetch(mailbox), account }
    : { screen: 'list', account }
}

export const DELETION_RUNS: Note = {
  title: 'Your emails are being deleted',
  text: 'This can take a few seconds. Then you are signed out by itself.',
}

export const DELETE_QUESTION: Note = {
  title: 'Delete everything and sign out?',
  text: 'This removes your fetched emails, your choices and the saved sign-in from this tool, and ends its permission at Google. Your emails in Gmail stay as they are.',
}
