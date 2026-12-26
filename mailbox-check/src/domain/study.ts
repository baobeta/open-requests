import { isDateText } from './dates'
import {
  ASKERS, CAUSES, CHANNELS, CONSEQUENCES, FIRST_REPLY_CAUSES, YES_NO,
  type ClientRequest, type DateText, type Study,
} from './types'

export const emptyRequest = (id: string, project = ''): ClientRequest => ({
  id, project, title: '', askedBy: '', channel: '',
  received: '', firstReply: '', needed: '', fullAnswer: '',
  firstReplyCause: '', fullAnswerCause: '', proof: '',
  missingInput: '', inputOwner: '', inputAsked: '', inputArrived: '',
  clientTold: '', incompleteFile: '', consequence: '',
})

export const newStudy = (checkDate: DateText): Study => ({
  version: 1,
  settings: { checkDate, firstReplyLimit: 2, minCases: 20, stopShare: null, holidays: [] },
  projects: [1, 2, 3].map((n) => ({ code: `P${n}`, kind: '', size: '' })),
  requests: [],
})

export const serialiseStudy = (study: Study): string => JSON.stringify(study, null, 2)

type Check = (value: unknown) => boolean
const text: Check = (value) => typeof value === 'string'
const date: Check = (value) => value === '' || (typeof value === 'string' && isDateText(value))
const oneOf = (options: readonly string[]): Check => (value) => value === '' || options.includes(value as string)
const count: Check = (value) => Number.isInteger(value) && (value as number) >= 0
const share: Check = (value) => value === null || (typeof value === 'number' && value >= 0 && value <= 1)
const listOf = (check: Check): Check => (value) => Array.isArray(value) && value.every(check)
const shape = (checks: Record<string, Check>): Check => (value) =>
  typeof value === 'object' && value !== null &&
  Object.entries(checks).every(([key, check]) => check((value as Record<string, unknown>)[key]))

const requestChecks: Record<keyof ClientRequest, Check> = {
  id: (value) => typeof value === 'string' && value !== '',
  project: text, title: text, askedBy: oneOf(ASKERS), channel: oneOf(CHANNELS),
  received: date, firstReply: date, needed: date, fullAnswer: date,
  firstReplyCause: oneOf(FIRST_REPLY_CAUSES), fullAnswerCause: oneOf(CAUSES), proof: text,
  missingInput: text, inputOwner: text, inputAsked: date, inputArrived: date,
  clientTold: oneOf(YES_NO), incompleteFile: oneOf(YES_NO), consequence: oneOf(CONSEQUENCES),
}

const isStudy = shape({
  version: (value) => value === 1,
  settings: shape({ checkDate: date, firstReplyLimit: count, minCases: count, stopShare: share, holidays: listOf(date) }),
  projects: listOf(shape({ code: text, kind: text, size: text })),
  requests: listOf(shape(requestChecks)),
})

/** Files can be edited or damaged outside the app, so every field is checked. */
export function parseStudy(content: string): Study {
  let value: unknown
  try {
    value = JSON.parse(content)
  } catch {
    value = null
  }
  if (!isStudy(value)) throw new Error('This is not a mailbox check file')
  const study = value as Study
  if (new Set(study.requests.map((request) => request.id)).size !== study.requests.length) {
    throw new Error('This is not a mailbox check file')
  }
  return study
}
