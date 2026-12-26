import { daysBetween, workingDaysBetween } from './dates'
import { judgeFirstReply, judgeFullAnswer } from './judge'
import type { ClientRequest, Settings } from './types'

export interface Review {
  /** The next thing to fill in or correct. Null when the request is finished. */
  todo: string | null
  /** Points to look at again. They do not block the results. */
  notes: string[]
}

export function reviewRequest(request: ClientRequest, settings: Settings): Review {
  return { todo: findTodo(request, settings), notes: request.received ? findNotes(request, settings) : [] }
}

const waitedForInput = (request: ClientRequest) => request.fullAnswerCause === 'D1' || request.fullAnswerCause === 'D2'

function findTodo(request: ClientRequest, settings: Settings): string | null {
  const { received, firstReply, fullAnswer } = request
  if (!received) return 'Add the date it arrived'
  if (!settings.checkDate) return 'Add the check date in Set up'
  if ((firstReply && firstReply < received) || (fullAnswer && fullAnswer < received)) return 'A reply is dated before the request'
  if ([received, firstReply, fullAnswer].some((date) => date > settings.checkDate)) return 'A date is later than the check date'
  if (fullAnswer && !firstReply) return 'Add the first reply date'
  if (fullAnswer && fullAnswer < firstReply) return 'The full answer is dated before the first reply'

  const lateFirst = judgeFirstReply(request, settings).status === 'late'
  const lateFull = judgeFullAnswer(request, settings) === 'late'
  if (lateFirst && !request.firstReplyCause) return 'Choose why the first reply was late'
  if (lateFull && !request.fullAnswerCause) return 'Choose why the full answer was late'
  if ((lateFirst || lateFull) && !request.proof.trim()) return 'Add proof of the cause'
  if (lateFull && waitedForInput(request) && !request.inputAsked) return 'Add the date you asked for the input'
  if (!request.incompleteFile) return 'Say if it asked you to fix something already sent'
  if ((lateFirst || lateFull || request.incompleteFile === 'Yes') && !request.consequence) return 'Choose what happened next'
  return null
}

function findNotes(request: ClientRequest, settings: Settings): string[] {
  const notes: string[] = []
  const fullAnswer = judgeFullAnswer(request, settings)
  if (
    fullAnswer === 'late' && waitedForInput(request) && request.inputAsked &&
    workingDaysBetween(request.received, request.inputAsked, settings.holidays) > settings.firstReplyLimit
  ) {
    notes.push('You asked for the input late. Did an earlier step fail first?')
  }
  if (settings.checkDate) {
    const age = daysBetween(request.received, settings.checkDate)
    if (age < 30 || age > 90) notes.push('It arrived outside the 30 to 90 day period')
  }
  if (fullAnswer === 'no-date') notes.push('No date to judge the full answer')
  return notes
}
