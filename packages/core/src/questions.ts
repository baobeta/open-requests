import { isOutside, type Email, type Thread } from './mail.ts'

export type Status = 'open' | 'answered' | 'unclear'

export type FoundQuestion = { emailId: string; quote: string; status: Status }

export type CheckedQuestion = FoundQuestion & { needsPersonToCheck: boolean; isConfirmed: boolean }

export type CheckedAnswer = { outcome: 'checked'; found: FoundQuestion[] }

export type FailedAnswer = {
  outcome: 'failed'
  reason: string
  isPaid?: true
  isRefused?: true
  isOutcomeUnknown?: true
  wasLongerThanBytes?: number
}

export type FinderAnswer = CheckedAnswer | FailedAnswer

export type ThreadResult = { thread: Thread; answer: FinderAnswer }

export const ignoringSpacesAndCapitals = (text: string): string => text.replace(/\s+/g, ' ').trim().toLowerCase()

const wordsWrittenIn = (email: Email, { emails: [firstEmail] }: Thread): string =>
  ignoringSpacesAndCapitals(email.id === firstEmail?.id ? `${email.subject}\n${email.body}` : email.body)

const isQuotedFromOutsideEmail = (thread: Thread, { emailId, quote }: FoundQuestion): boolean => {
  const email = thread.emails.find(({ id }) => id === emailId)
  const words = ignoringSpacesAndCapitals(quote)
  return email !== undefined && isOutside(email.from) && words !== '' && wordsWrittenIn(email, thread).includes(words)
}

export const checkQuestions = (thread: Thread, found: FoundQuestion[]): CheckedQuestion[] =>
  found.map((question) => {
    const isConfirmed = isQuotedFromOutsideEmail(thread, question)
    const isUnconfirmedAnswer = !isConfirmed && question.status === 'answered'
    const status = isUnconfirmedAnswer ? 'unclear' : question.status
    return { ...question, status, needsPersonToCheck: !isConfirmed || status === 'unclear', isConfirmed }
  })

export const isListed = ({ status }: FoundQuestion): boolean => status !== 'answered'

export const listedQuestions = (thread: Thread, found: FoundQuestion[]): CheckedQuestion[] =>
  checkQuestions(thread, found).filter(isListed)
