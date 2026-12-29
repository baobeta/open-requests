import { z } from 'zod'
import { calculateCents, type AiFinder, type AiPrice, type TokensUsed } from './aiSpending.ts'
import { countBytes, countMostTokens, describeThread, LONGEST_CONVERSATION_IN_BYTES } from './claudePrompt.ts'
import type { Failure } from './commandResult.ts'
import type { Thread } from './mail.ts'
import type { FailedAnswer, FinderAnswer, ThreadResult } from './questions.ts'
import { isRefusal, type FailedCall } from './threadChecks.ts'

export type CallPlan = { outcome: 'may-ask'; highestCents: number } | FailedAnswer

export type AfterFailedCall = {
  isReservationKept: boolean
  answer: FailedAnswer
  answerForTheRest: FailedAnswer | null
}

export type AnswerWithoutMessage = { hasReadEvent: boolean; requestId: string | null; contentType: string | null }

export const CONVERSATION_TOO_LONG: FailedAnswer = {
  outcome: 'failed',
  reason:
    'This conversation is too long to be sent to Claude, so it was not checked. Read it yourself to see if a question is open',
  wasLongerThanBytes: LONGEST_CONVERSATION_IN_BYTES,
}

export const PRICE_ABOVE_LIMIT: FailedAnswer = {
  outcome: 'failed',
  reason:
    'To check this conversation with Claude could cost more than the limit of a whole day, so it was not checked. Tell the person who runs this tool',
}

export const CONVERSATION_REFUSED: FailedAnswer = {
  outcome: 'failed',
  reason: 'Claude refused this conversation, so it was not checked. It is sent again when you open the page tomorrow',
  isRefused: true,
}

export const CLAUDE_NOT_REACHED: FailedAnswer = {
  outcome: 'failed',
  reason:
    'Claude could not be reached, so this conversation was not checked. Open the page again in some minutes to try once more',
}

export const CLAUDE_DID_NOT_ANSWER: FailedAnswer = {
  outcome: 'failed',
  reason:
    'Claude did not answer for this conversation, so it was not checked. It is tried again when you open the page tomorrow',
  isOutcomeUnknown: true,
}

export const REFUSED_FOR_UNKNOWN_REASON: FailedAnswer = {
  outcome: 'failed',
  reason:
    'Claude refused this conversation and answered no later one, so the reason may be another one than its content. It is sent again when you open the page the next time',
}

export const SPENDING_LIMIT_AT_ANTHROPIC: FailedAnswer = {
  outcome: 'failed',
  reason:
    'The spending limit at Anthropic is reached, so this conversation was not checked. Tell the person who runs this tool. It is sent again when you open the page after the limit is raised',
}

const STARTS_OF_SPENDING_LIMIT_MESSAGE = [
  'You have reached your specified API usage limits',
  'You have reached your specified workspace API usage limits',
]

const STATUSES_ABOUT_THE_CONVERSATION = [400, 413]

export const NO_ANSWER_IN_TIME = 'no answer in time'
export const NOT_AN_ANSWER_OF_CLAUDE = 'not an answer of Claude'

const STREAM_OF_EVENTS = /^text\/event-stream\s*(?:;|$)/i
const STATUSES_OF_A_TIMEOUT = [408, 504]
const TYPE_OF_A_TIMEOUT = 'timeout_error'

const CAUSES_BEFORE_CLAUDE_READS_ANYTHING = [
  NOT_AN_ANSWER_OF_CLAUDE,
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'CERT_HAS_EXPIRED',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'ERR_TLS_CERT_ALTNAME_INVALID',
]

export const planCall = (
  thread: Thread,
  { price, centsPerPersonAndDay, centsPerDay }: Omit<AiFinder, 'finder'>,
): CallPlan => {
  if (countBytes(describeThread(thread)) > LONGEST_CONVERSATION_IN_BYTES) return CONVERSATION_TOO_LONG
  const highestCents = calculateCents(countMostTokens(thread), price)
  return highestCents > Math.min(centsPerPersonAndDay, centsPerDay)
    ? PRICE_ABOVE_LIMIT
    : { outcome: 'may-ask', highestCents }
}

const failedCallSchema = z.object({
  status: z.number().nullable().catch(null),
  type: z.string().nullable().catch(null),
  apiMessage: z.string().nullable().catch(null),
})

export const readFailedCall = (error: unknown, cause: string): FailedCall => {
  const { data } = failedCallSchema.safeParse(error)
  return { status: data?.status ?? null, cause, type: data?.type ?? null, message: data?.apiMessage ?? null }
}

const isAboutSpendingLimit = ({ message }: FailedCall): boolean =>
  message !== null && STARTS_OF_SPENDING_LIMIT_MESSAGE.some((start) => message.startsWith(start))

const isTimeout = ({ status, cause, type }: FailedCall): boolean =>
  cause === NO_ANSWER_IN_TIME ||
  type === TYPE_OF_A_TIMEOUT ||
  (status !== null && STATUSES_OF_A_TIMEOUT.includes(status))

const isBrokenOffByClaude = ({ status, type }: FailedCall): boolean => status === null && type !== null

const stopLoad = (answer: FailedAnswer): AfterFailedCall => ({
  isReservationKept: false,
  answer,
  answerForTheRest: answer,
})

export const canBeFromClaude = ({ hasReadEvent, requestId, contentType }: AnswerWithoutMessage): boolean =>
  hasReadEvent || requestId !== null || STREAM_OF_EVENTS.test(contentType ?? '')

export const decideAfterFailedCall = (failedCall: FailedCall): AfterFailedCall => {
  const { status, cause } = failedCall
  if (isTimeout(failedCall) || isBrokenOffByClaude(failedCall))
    return { isReservationKept: true, answer: CLAUDE_DID_NOT_ANSWER, answerForTheRest: CLAUDE_NOT_REACHED }
  if (status !== null && isAboutSpendingLimit(failedCall)) return stopLoad(SPENDING_LIMIT_AT_ANTHROPIC)
  if (status !== null && STATUSES_ABOUT_THE_CONVERSATION.includes(status))
    return { isReservationKept: false, answer: CONVERSATION_REFUSED, answerForTheRest: null }
  if (status !== null || CAUSES_BEFORE_CLAUDE_READS_ANYTHING.includes(cause)) return stopLoad(CLAUDE_NOT_REACHED)
  return { isReservationKept: true, answer: CLAUDE_DID_NOT_ANSWER, answerForTheRest: null }
}

const isAnsweredByClaude = (answer: FinderAnswer): boolean => answer.outcome === 'checked' || answer.isPaid === true

export const judgeRefusals = (results: ThreadResult[]): ThreadResult[] =>
  results.map((result, position) => {
    const isServiceWorking = results.slice(position + 1).some(({ answer }) => isAnsweredByClaude(answer))
    return isRefusal(result.answer) && !isServiceWorking ? { ...result, answer: REFUSED_FOR_UNKNOWN_REASON } : result
  })

type EndedCall = { highestCents: number; tokens: TokensUsed | undefined; isReservationKept: boolean }

export const correctReservedPrice = (
  { highestCents, tokens, isReservationKept }: EndedCall,
  price: AiPrice,
): { tokens: TokensUsed; cents: number } | null => {
  if (tokens !== undefined) return { tokens, cents: calculateCents(tokens, price) - highestCents }
  return isReservationKept ? null : { tokens: { input: 0, output: 0 }, cents: -highestCents }
}

const DECIMALS_OF_A_PRICE = 4

export const describePriceAboveReserved = ({
  highestCents,
  change,
}: {
  highestCents: number
  change: { cents: number } | null
}): string | null =>
  change === null || change.cents <= 0
    ? null
    : `A check with Claude cost ${(highestCents + change.cents).toFixed(DECIMALS_OF_A_PRICE)} US cents, more than the ${highestCents.toFixed(DECIMALS_OF_A_PRICE)} that were counted before it`

type Correction = { outcome: 'saved' } | { outcome: 'person-is-gone' } | Failure

export const describeCorrection = (correction: Correction): string | null => {
  switch (correction.outcome) {
    case 'saved':
      return null
    case 'person-is-gone':
      return 'A person was deleted while Claude checked a conversation. The sums of this person are gone, and the sum for everybody has the real price'
    case 'failed':
      return `The real price of a check with Claude could not be saved, so the highest possible price stays counted. ${correction.reason}`
  }
}
