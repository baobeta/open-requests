import {
  needSignIn,
  readAccountAnswer,
  readDeletionAnswer,
  readFetchStart,
  type AccountAnswer,
} from './accountMessages.ts'
import { describeSignInRefusal } from './accountView.ts'
import type { Note } from './draftView.ts'
import { endWithFullStop } from './wording.ts'

export type AccountNote = Note & { isInformation?: true }

export type SignInInAddress = { refusal: string | null; permission: string | null }

export type AccountState = {
  answer: AccountAnswer | null
  isAnswered: boolean
  isDeleting: boolean
  message: AccountNote | null
}

type SignedInAnswer = Extract<AccountAnswer, { outcome: 'signed-in' }>

const LIST_OF_INVENTED_EMAILS = 'invented emails'
const NOT_FETCHED = 'No new email was fetched'
const TRY_AGAIN = 'The server did not answer. Try again in a moment'

const EVERYTHING_ENDED = 'They are deleted from the database, and the permission of this tool at Google has ended'
const TRACES_CAN_STAY = 'Traces can stay in the files of the database and in backups until they are overwritten'

const SESSION_ENDED: Note = {
  title: 'You are signed out',
  text: 'The sign-in ended in another window or after some time without use. Sign in again to see your list',
}

const NOTHING_DELETED: Note = {
  title: 'Nothing was deleted',
  text: 'You were signed out before. Sign in again, and then delete your emails',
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
  answer?.outcome === 'signed-in' ? needSignIn(answer.label) : answer

export const endSession = (state: AccountState): AccountState =>
  isSignedIn(state) ? { ...state, answer: showSignIn(state.answer), isDeleting: false, message: SESSION_ENDED } : state

const isOtherPerson = (before: AccountAnswer | null, now: AccountAnswer): now is SignedInAnswer =>
  before?.outcome === 'signed-in' && now.outcome === 'signed-in' && before.personId !== now.personId

const isFetchNoteOver = ({ answer: before, message }: AccountState, now: AccountAnswer): boolean =>
  message?.title === NOT_FETCHED &&
  before?.outcome === 'signed-in' &&
  now.outcome === 'signed-in' &&
  (now.mailbox.isFetching || now.mailbox.fetchedAt !== before.mailbox.fetchedAt)

export const adoptAccount = (state: AccountState, text: string | null, wasClickRefused = false): AccountState => {
  const answer = readAccountAnswer(text ?? '')
  const isDeleting = state.isDeleting && !wasClickRefused
  if (answer === null) return { ...state, isAnswered: true, isDeleting }
  if (isSignedIn(state) && answer.outcome === 'sign-in-needed') return endSession(state)
  if (isOtherPerson(state.answer, answer))
    return {
      answer,
      isAnswered: true,
      isDeleting: false,
      message: describeOtherPerson(answer.address, wasClickRefused),
    }
  return { answer, isAnswered: true, isDeleting, message: isFetchNoteOver(state, answer) ? null : state.message }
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
      answer: { ...answer, mailbox: { ...answer.mailbox, isFetching: true, problem: null } },
      message: null,
    }
  if (answer.mailbox.isFetching) return state
  return {
    ...state,
    message: started ? { title: NOT_FETCHED, text: started.reason } : describeFailedAction(NOT_FETCHED),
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

export const adoptDeletion = (state: AccountState, text: string | null): AccountState => {
  const deleted = readDeletionAnswer(text ?? '')
  if (deleted === null) {
    const message = isSignedIn(state) ? describeFailedAction('Your emails were not deleted') : NOTHING_DELETED
    return { ...state, isDeleting: false, message }
  }
  return {
    ...state,
    answer: showSignIn(state.answer),
    isDeleting: false,
    message: {
      title: 'Your emails are deleted',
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

export const mustAskAgain = ({ answer }: AccountState): boolean =>
  answer?.outcome === 'signed-in' && answer.mailbox.isFetching
