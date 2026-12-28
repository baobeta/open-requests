import { workingDaysBetween } from './dates'
import type { ClientRequest, Settings } from './types'

export type FirstReplyStatus = 'unknown' | 'open' | 'on-time' | 'late'
export type FullAnswerStatus = FirstReplyStatus | 'no-date'

export interface FirstReplyJudgement {
  status: FirstReplyStatus
  workingDaysElapsed: number
}

export function judgeFirstReply(request: ClientRequest, settings: Settings): FirstReplyJudgement {
  const end = request.firstReply || settings.checkDate
  if (!request.received || !end) return { status: 'unknown', workingDaysElapsed: 0 }
  const workingDaysElapsed = workingDaysBetween(request.received, end, settings.holidays)
  if (workingDaysElapsed > settings.firstReplyLimit) return { status: 'late', workingDaysElapsed }
  return { status: request.firstReply ? 'on-time' : 'open', workingDaysElapsed }
}

export function judgeFullAnswer(request: ClientRequest, settings: Settings): FullAnswerStatus {
  if (!request.received) return 'unknown'
  if (!request.needed) return 'no-date'
  const end = request.fullAnswer || settings.checkDate
  if (!end) return 'unknown'
  if (end > request.needed) return 'late'
  return request.fullAnswer ? 'on-time' : 'open'
}
