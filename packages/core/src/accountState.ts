import {
  readAccountAnswer,
  readDeletionAnswer,
  readFetchStart,
  SIGN_IN_NEEDED,
  type AccountAnswer,
} from './accountMessages.ts'
import { describeSignInRefusal } from './accountView.ts'
import type { Note } from './draftView.ts'
import { endWithFullStop } from './wording.ts'

export type SignInInAddress = { refusal: string | null; permission: string | null }

export type AccountState = { answer: AccountAnswer | null; isAnswered: boolean; message: Note | null }

type SignedInAnswer = Extract<AccountAnswer, { outcome: 'signed-in' }>

const LIST_OF_INVENTED_EMAILS = 'invented emails'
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
  message: describeRefusalAtStart(signIn),
})

const isSignedIn = ({ answer }: AccountState): boolean => answer?.outcome === 'signed-in'

export const endSession = (state: AccountState): AccountState =>
  isSignedIn(state) ? { ...state, answer: SIGN_IN_NEEDED, message: SESSION_ENDED } : state

const isOtherPerson = (before: AccountAnswer | null, now: AccountAnswer): now is SignedInAnswer =>
  before?.outcome === 'signed-in' && now.outcome === 'signed-in' && before.personId !== now.personId

export const adoptAccount = (state: AccountState, text: string | null, wasClickRefused = false): AccountState => {
  const answer = readAccountAnswer(text ?? '')
  if (answer === null) return { ...state, isAnswered: true }
  if (isSignedIn(state) && answer.outcome === 'sign-in-needed') return endSession(state)
  const message = isOtherPerson(state.answer, answer)
    ? describeOtherPerson(answer.address, wasClickRefused)
    : state.message
  return { answer, isAnswered: true, message }
}

export const adoptFetchStart = (state: AccountState, text: string | null): AccountState => {
  const { answer } = state
  if (answer?.outcome !== 'signed-in') return state
  const started = readFetchStart(text ?? '')
  if (started === null) return { ...state, message: describeFailedAction('No new email was fetched') }
  return started.outcome === 'started'
    ? {
        ...state,
        answer: { ...answer, mailbox: { ...answer.mailbox, isFetching: true, problem: null } },
        message: null,
      }
    : { ...state, message: { title: 'No new email was fetched', text: started.reason } }
}

export const adoptSignOut = (state: AccountState, text: string | null): AccountState => {
  if (!isSignedIn(state)) return state
  return readAccountAnswer(text ?? '')?.outcome === 'sign-in-needed'
    ? { ...state, answer: SIGN_IN_NEEDED, message: null }
    : { ...state, message: describeFailedAction('You are still signed in') }
}

export const adoptDeletion = (state: AccountState, text: string | null): AccountState => {
  const deleted = readDeletionAnswer(text ?? '')
  if (deleted === null) {
    const message = isSignedIn(state) ? describeFailedAction('Your emails were not deleted') : NOTHING_DELETED
    return { ...state, message }
  }
  return {
    ...state,
    answer: SIGN_IN_NEEDED,
    message: {
      title: 'Your emails are deleted',
      text: `${endWithFullStop(deleted.notice ?? EVERYTHING_ENDED)} ${TRACES_CAN_STAY}`,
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
