import type { EmailUse, MailboxState } from './accountMessages.ts'
import type { AccountNote, AccountState } from './accountState.ts'
import type { Note } from './draftView.ts'
import { DAYS_OF_FETCHED_EMAILS, HIGHEST_THREAD_LIMIT } from './gmailFetch.ts'
import { LONGEST_SIGN_IN_IN_MINUTES, PERMISSIONS_AT_GOOGLE } from './gmailSignIn.ts'
import { describeBackgroundChecks } from './mailboxCheck.ts'
import { describeKeptEmails } from './oldEmails.ts'
import { CHECK_NOT_STARTED, SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES, SIGN_IN_AGAIN } from './personFetch.ts'
import { countOf, endWithFullStop, quoted } from './wording.ts'

export type AccountView = {
  personId: string
  address: string
  status: string
  background: string
  isFetching: boolean
  isDeleting: boolean
  canFetch: boolean
  fetchWait: string | null
  mustSignIn: boolean
  notes: AccountNote[]
}

export type ScreenView =
  | { screen: 'loading' | 'failed' }
  | { screen: 'sign-in'; about: string[]; notes: AccountNote[] }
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
    'The permission that this tool had at Google has ended too, so new emails can only be checked after you sign in again',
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

const countMinutesSince = (time: string, now: Date): number =>
  Math.floor((now.getTime() - Date.parse(time)) / MILLISECONDS_PER_MINUTE)

const describeAge = (time: string, now: Date): string => {
  const minutes = countMinutesSince(time, now)
  if (minutes < 1) return 'just now'
  if (minutes < MINUTES_PER_HOUR) return `${countOf(minutes, 'minute')} ago`
  return minutes < MINUTES_PER_DAY
    ? `${countOf(Math.floor(minutes / MINUTES_PER_HOUR), 'hour')} ago`
    : `${countOf(Math.floor(minutes / MINUTES_PER_DAY), 'day')} ago`
}

const NOT_CHECKED_IN_BACKGROUND = 'Your emails are not checked until you sign in again.'
const NOBODY_CHECKS_IN_BACKGROUND = 'Your emails are not checked in the background at the moment.'
const NOBODY_DELETES_OLD_EMAILS = 'Old conversations are not deleted either until the checks go on.'
const CHECKS_STOPPED = 'The checks in the background have stopped.'
const AFTER_THE_PROBLEM = `After that, choose “${CHECK_FOR_NEW_EMAIL}”, and the checks go on.`
const AFTER_A_SIGN_IN = 'Sign out and sign in again, and they go on.'
const SENT_TO_CLAUDE =
  'These emails are sent to Claude, an AI service of the company Anthropic, to find the open questions.'

const describeChecks = ({ needsSignIn, isPlanned, problem }: MailboxState, emailUse: EmailUse): string => {
  if (needsSignIn) return NOT_CHECKED_IN_BACKGROUND
  if (problem === CHECK_NOT_STARTED) return NOBODY_CHECKS_IN_BACKGROUND
  if (isPlanned) return describeBackgroundChecks(emailUse)
  return problem === null
    ? `${CHECKS_STOPPED} ${AFTER_A_SIGN_IN}`
    : `${CHECKS_STOPPED} ${endWithFullStop(problem)} ${AFTER_THE_PROBLEM}`
}

const describeBackground = (mailbox: MailboxState, emailUse: EmailUse): string => {
  const isAnybodyAtWork = mailbox.needsSignIn || mailbox.problem !== CHECK_NOT_STARTED
  const kept = isAnybodyAtWork ? describeKeptEmails(emailUse.keepEmailsDays) : NOBODY_DELETES_OLD_EMAILS
  return `${describeChecks(mailbox, emailUse)} ${kept}`
}

const describeStatus = ({ isFetching, fetchedAt }: MailboxState, now: Date): string => {
  if (isFetching) return 'Checking now'
  return fetchedAt === null ? 'Not checked yet' : `Checked ${describeAge(fetchedAt, now)}`
}

const isCheckedShortlyBefore = (fetchedAt: string, now: Date): boolean =>
  countMinutesSince(fetchedAt, now) < SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES

const describeFetchWait = ({ fetchedAt, nextFetchAt }: MailboxState, now: Date): string | null => {
  if (nextFetchAt === null) return null
  const minutes = Math.ceil((Date.parse(nextFetchAt) - now.getTime()) / MILLISECONDS_PER_MINUTE)
  const isPossible = minutes > 0 && minutes <= SHORTEST_TIME_BETWEEN_FETCHES_IN_MINUTES
  if (!isPossible) return null
  const nextCheck = `The next check can start in ${countOf(minutes, 'minute')}`
  return fetchedAt !== null && isCheckedShortlyBefore(fetchedAt, now)
    ? `Checked ${describeAge(fetchedAt, now)}. ${nextCheck}`
    : nextCheck
}

const describeMissingFirstFetch = ({ isFetching, needsSignIn, problem }: MailboxState): Note => {
  if (isFetching) return FIRST_FETCH_RUNS
  const reason = needsSignIn ? SIGN_IN_AGAIN : `Choose “${CHECK_FOR_NEW_EMAIL}” to fetch them`
  return { title: 'Your emails were not fetched', text: endWithFullStop(problem ?? reason) }
}

const describeFailedCheck = ({ needsSignIn, problem }: MailboxState): AccountNote[] => {
  if (needsSignIn)
    return [
      { title: 'New emails cannot be checked', text: `${endWithFullStop(problem ?? SIGN_IN_AGAIN)} ${EARLIER_EMAILS}` },
    ]
  if (problem === null) return []
  const text = `${endWithFullStop(problem)} ${EARLIER_EMAILS}`
  if (problem === CHECK_NOT_STARTED)
    return [{ title: 'New emails are not checked at the moment', text, isInformation: true }]
  return [{ title: 'The last check did not work', text, isInformation: true, canTryAgain: true }]
}

const describeMailboxNotes = (mailbox: MailboxState): AccountNote[] => {
  const { fetchedAt, hasMore, leftOutCount } = mailbox
  if (fetchedAt === null) return []
  const missing = [
    ...(hasMore
      ? [
          `Your label has more than ${HIGHEST_THREAD_LIMIT} conversations of the last ${DAYS_OF_FETCHED_EMAILS} days. Only ${HIGHEST_THREAD_LIMIT} were fetched.`,
        ]
      : []),
    ...(leftOutCount > 0
      ? [`${countOf(leftOutCount, 'conversation')} could not be read. “${CHECK_FOR_NEW_EMAIL}” tries again.`]
      : []),
  ]
  return [
    ...describeFailedCheck(mailbox),
    ...(missing.length > 0 ? [{ title: 'Some emails are missing', text: missing.join(' ') }] : []),
  ]
}

const describeSignIn = ({ label, isSentToClaude, ...setting }: EmailUse): string[] => [
  `Sign in to see who is waiting for your answer. This tool only reads your Gmail, and only the emails with the label ${quoted(label)}.`,
  `${describeBackgroundChecks(setting)} ${describeKeptEmails(setting.keepEmailsDays)}`,
  ...(isSentToClaude ? [SENT_TO_CLAUDE] : []),
]

export const buildAccountView = ({ answer, isAnswered, isDeleting, message }: AccountState, now: Date): ScreenView => {
  if (answer === null) return { screen: isAnswered ? 'failed' : 'loading' }
  if (answer.outcome === 'no-sign-in-needed') return { screen: 'list', account: null }
  const messages = message === null ? [] : [{ ...message, text: endWithFullStop(message.text) }]
  if (answer.outcome === 'sign-in-needed')
    return { screen: 'sign-in', about: describeSignIn(answer.emailUse), notes: messages }
  const { personId, address, emailUse, mailbox } = answer
  const account: AccountView = {
    personId,
    address,
    status: describeStatus(mailbox, now),
    background: describeBackground(mailbox, emailUse),
    isFetching: mailbox.isFetching,
    isDeleting,
    canFetch: !mailbox.isFetching && !mailbox.needsSignIn,
    fetchWait: describeFetchWait(mailbox, now),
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
