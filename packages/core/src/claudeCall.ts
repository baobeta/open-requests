import { calculateCents, type AiFinder, type AiPrice, type TokensUsed } from './aiSpending.ts'
import { countBytes, countMostTokens, describeThread, LONGEST_CONVERSATION_IN_BYTES } from './claudePrompt.ts'
import type { Failure } from './commandResult.ts'
import type { Thread } from './mail.ts'
import type { FailedAnswer } from './questions.ts'
import { THREAD_NOT_CHECKED, type FailedCall } from './threadChecks.ts'

export type CallPlan = { outcome: 'may-ask'; highestCents: number } | FailedAnswer

export type AfterFailedCall = { isReservationKept: boolean; isClaudeReachable: boolean; answer: FailedAnswer }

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

const STATUSES_ABOUT_THE_CONVERSATION = [400, 413]

const CAUSES_BEFORE_ANYTHING_IS_SENT = [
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

export const decideAfterFailedCall = ({ status, cause }: FailedCall): AfterFailedCall => {
  if (status !== null && STATUSES_ABOUT_THE_CONVERSATION.includes(status))
    return { isReservationKept: false, isClaudeReachable: true, answer: CONVERSATION_REFUSED }
  if (status !== null || CAUSES_BEFORE_ANYTHING_IS_SENT.includes(cause))
    return { isReservationKept: false, isClaudeReachable: false, answer: CLAUDE_NOT_REACHED }
  return { isReservationKept: true, isClaudeReachable: true, answer: THREAD_NOT_CHECKED }
}

type EndedCall = { highestCents: number; tokens: TokensUsed | undefined; isReservationKept: boolean }

export const correctReservedPrice = (
  { highestCents, tokens, isReservationKept }: EndedCall,
  price: AiPrice,
): { tokens: TokensUsed; cents: number } | null => {
  if (tokens !== undefined) return { tokens, cents: calculateCents(tokens, price) - highestCents }
  return isReservationKept ? null : { tokens: { input: 0, output: 0 }, cents: -highestCents }
}

export const reportUncorrectedPrice = ({ reason }: Failure): string =>
  `The real price of a check with Claude could not be saved, so the highest possible price stays counted. ${reason}`
