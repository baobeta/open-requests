import {
  needSignIn,
  readAccountAnswer,
  readDeletionAnswer,
  readFetchStart,
  type AccountAnswer,
} from './accountMessages.ts'
import { describeSignInRefusal } from './accountView.ts'
import type { Note } from './draftView.ts'
import { PERMISSIONS_AT_GOOGLE } from './gmailSignIn.ts'
import { NO_SESSION } from './localServer.ts'
import type { ServerAnswer } from './markMessages.ts'
import { endWithFullStop } from './wording.ts'

export type AccountNote = Note & { isInformation?: true; canTryAgain?: true }

export type SignInInAddress = { refusal: string | null; permission: string | null }

export type AccountState = {
  answer: AccountAnswer | null
  isAnswered: boolean
  isDeleting: boolean
  message: AccountNote | null
}

type SignedInAnswer = Extract<AccountAnswer, { outcome: 'signed-in' }>

const LIST_OF_INVENTED_EMAILS = 'invented emails'
const NOT_FETCHED = 'No new check was started'
const TRY_AGAIN = 'The server did not answer. Try again in a moment'

const EVERYTHING_ENDED = 'They are deleted from the database, and the permission of this tool at Google has ended'
const TRACES_CAN_STAY = 'Traces can stay in the files of the database and in backups until they are overwritten'

const SESSION_ENDED: Note = {
  title: 'You are signed out',
  text: 'The sign-in ended in another window or after some time without use. Sign in again to see your list',
}

const SIGNED_OUT_BEFORE_DELETION: Note = {
  title: 'You are signed out',
  text: 'This click deleted nothing, because the sign-in had ended before. Sign in again to see what is still there',
}

const DELETION_UNCLEAR = 'It is not known whether your emails were deleted'
const EMAILS_DELETED = 'Your emails are deleted'
const EMAILS_NOT_DELETED = 'Your emails were not deleted'

const DELETED_WITHOUT_ANSWER: Note = {
  title: EMAILS_DELETED,
  text: `They are deleted from the database, but the server did not say whether the permission of this tool at Google has ended. Look for it at ${PERMISSIONS_AT_GOOGLE}. ${TRACES_CAN_STAY}`,
}

const describeOtherPerson = (address: string, wasClickRefused: boolean): Note => ({
  title: 'Somebody else signed in in this browser',
  text: `This page now shows the emails of ${address}${wasClickRefused ? '. Nothing was changed by your last click' : ''}`,
})

const describeFailedAction = (title: string): Note => ({ title, text: TRY_AGAIN })

export const NOTHING_IN_ADDRESS: SignInInAddress = { refusal: null, permission: null }

const describeRefusalAtStart = ({ refusal, permission }: SignInInAddress): Note | null => {
  const text = describeSignInRefusal(refusal ?? '', permission ?? '')
  return text === null ? null : { title: 'The sign-in did not work', text }
}

export const startAccount = (signIn: SignInInAddress): AccountState => ({
  answer: null,
  isAnswered: false,
  isDeleting: false,
  message: describeRefusalAtStart(signIn),
})

const isSignedIn = ({ answer }: AccountState): boolean => answer?.outcome === 'signed-in'

const showSignIn = (answer: AccountAnswer | null): AccountAnswer | null =>
  answer?.outcome === 'signed-in' ? needSignIn(answer.emailUse) : answer

export const isDeletionUnclear = ({ answer, message }: AccountState): boolean =>
  answer?.outcome === 'signed-in' && message?.title === DELETION_UNCLEAR

export const endSession = (state: AccountState): AccountState => {
  if (!isSignedIn(state) || state.isDeleting) return state
  const message = isDeletionUnclear(state) ? DELETED_WITHOUT_ANSWER : SESSION_ENDED
  return { ...state, answer: showSignIn(state.answer), message }
}

const isOtherPerson = (before: AccountAnswer | null, now: AccountAnswer): now is SignedInAnswer =>
  before?.outcome === 'signed-in' && now.outcome === 'signed-in' && before.personId !== now.personId

const isFetchNoteOver = ({ answer: before, message }: AccountState, now: AccountAnswer): boolean =>
  message?.title === NOT_FETCHED &&
  before?.outcome === 'signed-in' &&
  now.outcome === 'signed-in' &&
  (now.mailbox.isFetching || now.mailbox.fetchedAt !== before.mailbox.fetchedAt)

const findMessageStillTrue = (state: AccountState, now: AccountAnswer): AccountNote | null => {
  if (isDeletionUnclear(state)) return describeFailedAction(EMAILS_NOT_DELETED)
  return isFetchNoteOver(state, now) ? null : state.message
}

export const adoptAccount = (state: AccountState, text: string | null, wasClickRefused = false): AccountState => {
  if (state.isDeleting && !wasClickRefused) return state
  const known = { ...state, isAnswered: true, isDeleting: false }
  const answer = readAccountAnswer(text ?? '')
  if (answer === null) return known
  if (isSignedIn(state) && answer.outcome === 'sign-in-needed') return endSession(known)
  if (isOtherPerson(state.answer, answer))
    return { ...known, answer, message: describeOtherPerson(answer.address, wasClickRefused) }
  return { ...known, answer, message: findMessageStillTrue(state, answer) }
}

export const isFetchUnclear = ({ answer, message }: AccountState): boolean =>
  answer?.outcome === 'signed-in' && !answer.mailbox.isFetching && message?.title === NOT_FETCHED

export const adoptFetchStart = (state: AccountState, text: string | null): AccountState => {
  const { answer } = state
  if (answer?.outcome !== 'signed-in') return state
  const started = readFetchStart(text ?? '')
  if (started?.outcome === 'started')
    return {
      ...state,
      answer: { ...answer, mailbox: { ...answer.mailbox, isFetching: true, isPlanned: true, problem: null } },
      message: null,
    }
  if (answer.mailbox.isFetching) return state
  return {
    ...state,
    message: started
      ? { title: NOT_FETCHED, text: started.reason, isInformation: true }
      : describeFailedAction(NOT_FETCHED),
  }
}

export const adoptSignOut = (state: AccountState, text: string | null): AccountState => {
  if (!isSignedIn(state)) return state
  return readAccountAnswer(text ?? '')?.outcome === 'sign-in-needed'
    ? { ...state, answer: showSignIn(state.answer), message: null }
    : { ...state, message: describeFailedAction('You are still signed in') }
}

export const startDeletion = (state: AccountState): AccountState =>
  isSignedIn(state) ? { ...state, isDeleting: true, message: null } : state

const adoptFailedDeletion = (state: AccountState, { status }: ServerAnswer): AccountState => {
  const known = { ...state, isDeleting: false }
  if (status === NO_SESSION.status)
    return { ...known, answer: showSignIn(state.answer), message: SIGNED_OUT_BEFORE_DELETION }
  const wasRefused = status !== null && status >= 400
  return { ...known, message: describeFailedAction(wasRefused ? EMAILS_NOT_DELETED : DELETION_UNCLEAR) }
}

export const adoptDeletion = (state: AccountState, serverAnswer: ServerAnswer): AccountState => {
  const deleted = readDeletionAnswer(serverAnswer.text ?? '')
  if (deleted === null) return adoptFailedDeletion(state, serverAnswer)
  return {
    ...state,
    answer: showSignIn(state.answer),
    isDeleting: false,
    message: {
      title: EMAILS_DELETED,
      text: `${endWithFullStop(deleted.notice ?? EVERYTHING_ENDED)} ${TRACES_CAN_STAY}`,
      ...(deleted.notice === null && { isInformation: true }),
    },
  }
}

export const chooseListToLoad = ({ answer }: AccountState): string | null => {
  switch (answer?.outcome) {
    case 'no-sign-in-needed':
      return LIST_OF_INVENTED_EMAILS
    case 'signed-in':
      return answer.mailbox.fetchedAt === null ? null : `${answer.personId} ${answer.mailbox.fetchedAt}`
    default:
      return null
  }
}

export const mustLookNowAndThen = ({ answer, isDeleting }: AccountState): boolean =>
  !isDeleting && answer?.outcome === 'signed-in' && !answer.mailbox.isFetching

export const mustAskAgain = ({ answer, isDeleting }: AccountState): boolean =>
  !isDeleting && answer?.outcome === 'signed-in' && answer.mailbox.isFetching

export type UseOfPage = { isVisible: boolean; isUsed: boolean }

const isFirstFetchRunning = ({ answer }: AccountState): boolean =>
  answer?.outcome === 'signed-in' && answer.mailbox.isFetching && answer.mailbox.fetchedAt === null

export const mayAskNow = (state: AccountState, { isVisible, isUsed }: UseOfPage): boolean =>
  isVisible && (isUsed || isFirstFetchRunning(state))
