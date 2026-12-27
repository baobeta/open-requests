import { isOutside, type Thread } from './mail.ts'

export type Status = 'open' | 'answered' | 'unclear'

/** What a finder returns. It is not trusted until checkQuestions has seen it. */
export type FoundQuestion = { emailId: string; quote: string; status: Status }

export type CheckedQuestion = FoundQuestion & {
  /** True when a person must look, because a rule could not confirm the result. */
  checkThis: boolean
}

export type QuestionFinder = (thread: Thread) => Promise<FoundQuestion[]>

const squash = (text: string): string => text.replace(/\s+/g, ' ').trim().toLowerCase()

/** Keeps every result and marks the doubtful ones, so nothing disappears silently. */
export const checkQuestions = (thread: Thread, found: FoundQuestion[]): CheckedQuestion[] =>
  found.map((question) => {
    const email = thread.emails.find(({ id }) => id === question.emailId)
    const quote = squash(question.quote)
    const confirmed =
      email !== undefined &&
      isOutside(email.from) &&
      quote !== '' &&
      squash(email.body).includes(quote)
    // An unconfirmed "answered" could hide a real question, so it goes back on the list.
    const status = !confirmed && question.status === 'answered' ? 'unclear' : question.status
    return { ...question, status, checkThis: !confirmed || status === 'unclear' }
  })

/** Anything not clearly answered stays on the list. */
export const isListed = (question: FoundQuestion): boolean => question.status !== 'answered'
