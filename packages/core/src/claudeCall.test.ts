import { describe, expect, test } from 'vite-plus/test'
import { findPriceOfModel, MODELS_WITH_PRICE } from './aiSpending.ts'
import { inventedPeople, makeCase } from './case.ts'
import {
  canBeFromClaude,
  CLAUDE_DID_NOT_ANSWER,
  CLAUDE_NOT_REACHED,
  CONVERSATION_REFUSED,
  CONVERSATION_TOO_LONG,
  correctReservedPrice,
  decideAfterFailedCall,
  describeCorrection,
  describePriceAboveReserved,
  judgeRefusals,
  NO_ANSWER_IN_TIME,
  NOT_AN_ANSWER_OF_CLAUDE,
  planCall,
  PRICE_ABOVE_LIMIT,
  readFailedCall,
  REFUSED_FOR_UNKNOWN_REASON,
  SPENDING_LIMIT_AT_ANTHROPIC,
} from './claudeCall.ts'
import type { FinderAnswer } from './questions.ts'
import { countBytes, describeThread, LONGEST_CONVERSATION_IN_BYTES, LONGEST_REPLY_IN_TOKENS } from './claudePrompt.ts'
import { mustStore } from './threadChecks.ts'

const { mia, anna } = inventedPeople
const makeThread = (body: string) =>
  makeCase('x', 'direct', 'Visit', [{ day: '2026-11-02', from: anna, to: [mia], body }]).thread
const makeThreadOfBytes = (bytes: number, filling = 'x') => {
  const sizeOfRest = countBytes(describeThread(makeThread('')))
  return makeThread(filling.repeat((bytes - sizeOfRest) / countBytes(filling)))
}
const PRICE = { inputCentsPerMillion: 0, outputCentsPerMillion: 62.5, largeRequest: null }
const limits = { centsPerPersonAndDay: 10, centsPerDay: 100 }

describe('before a conversation is sent to Claude', () => {
  test('the highest possible price is known', () => {
    expect(planCall(makeThread('When is the visit?'), { ...limits, price: PRICE })).toEqual({
      outcome: 'may-ask',
      highestCents: 1,
    })
  })

  test('a conversation that is too long is not sent, and the page says why', () => {
    const wide = { ...limits, price: PRICE }
    expect(planCall(makeThreadOfBytes(LONGEST_CONVERSATION_IN_BYTES), wide)).toMatchObject({ outcome: 'may-ask' })
    expect(planCall(makeThreadOfBytes(LONGEST_CONVERSATION_IN_BYTES + 1), wide)).toEqual(CONVERSATION_TOO_LONG)
    expect(CONVERSATION_TOO_LONG.reason).toContain('too long')
  })

  test('letters that need more bytes make a conversation too long sooner', () => {
    const letters = LONGEST_CONVERSATION_IN_BYTES / 2
    expect(planCall(makeThread('x'.repeat(letters)), { ...limits, price: PRICE })).toMatchObject({ outcome: 'may-ask' })
    expect(planCall(makeThread('問'.repeat(letters)), { ...limits, price: PRICE })).toEqual(CONVERSATION_TOO_LONG)
  })

  test.each([
    ['one person', { centsPerPersonAndDay: 1, centsPerDay: 100 }],
    ['everybody', { centsPerPersonAndDay: 100, centsPerDay: 1 }],
  ])('a price that never fits into the limit for %s is not called a matter of tomorrow', (_name, tooLow) => {
    const price = { ...PRICE, outputCentsPerMillion: 63 }
    expect(planCall(makeThread('When is the visit?'), { ...tooLow, price })).toEqual(PRICE_ABOVE_LIMIT)
    expect(PRICE_ABOVE_LIMIT.reason).not.toContain('tomorrow')
  })

  test.each(MODELS_WITH_PRICE)(
    'no conversation that may be sent reaches the higher price of long ones: %s',
    (model) => {
      const price = findPriceOfModel(model)
      if (price === null) throw new Error('No price')
      const plan = planCall(makeThreadOfBytes(LONGEST_CONVERSATION_IN_BYTES), {
        price,
        centsPerPersonAndDay: 1_000,
        centsPerDay: 1_000,
      })
      if (plan.outcome !== 'may-ask') throw new Error('Not sent')
      const reply = (LONGEST_REPLY_IN_TOKENS * price.outputCentsPerMillion) / 1_000_000
      const mostForReading = (100_000 * price.inputCentsPerMillion) / 1_000_000
      expect(plan.highestCents).toBeGreaterThan(reply)
      expect(plan.highestCents).toBeLessThanOrEqual(reply + mostForReading)
    },
  )
})

const failedWith = (status: number | null, change: { cause?: string; type?: string; message?: string } = {}) => ({
  status,
  cause: 'unknown cause',
  type: null,
  message: null,
  ...change,
})

const PAGE_OF_A_NETWORK = { hasReadEvent: false, requestId: null, contentType: 'text/html' }

describe('after a call that failed', () => {
  test.each([400, 413])(
    'the answer %i belongs to the conversation: free, kept for today, and the others go on',
    (status) => {
      expect(decideAfterFailedCall(failedWith(status))).toEqual({
        isReservationKept: false,
        answer: CONVERSATION_REFUSED,
        answerForTheRest: null,
      })
      expect(CONVERSATION_REFUSED).toMatchObject({ isRefused: true })
    },
  )

  test.each([401, 402, 403, 404, 429, 500, 503, 529])(
    'the answer %i belongs to the service: free, and nothing else is sent now',
    (status) => {
      expect(decideAfterFailedCall(failedWith(status))).toEqual({
        isReservationKept: false,
        answer: CLAUDE_NOT_REACHED,
        answerForTheRest: CLAUDE_NOT_REACHED,
      })
    },
  )

  test.each(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'SELF_SIGNED_CERT_IN_CHAIN'])(
    'without a connection nothing was sent, so nothing is paid: %s',
    (cause) => {
      expect(decideAfterFailedCall(failedWith(null, { cause }))).toEqual({
        isReservationKept: false,
        answer: CLAUDE_NOT_REACHED,
        answerForTheRest: CLAUDE_NOT_REACHED,
      })
    },
  )

  test('a page that did not come from Claude costs nothing, and nothing else is sent now', () => {
    expect(decideAfterFailedCall(failedWith(null, { cause: NOT_AN_ANSWER_OF_CLAUDE }))).toEqual({
      isReservationKept: false,
      answer: CLAUDE_NOT_REACHED,
      answerForTheRest: CLAUDE_NOT_REACHED,
    })
  })

  test.each([
    ['it has a request id', { requestId: 'req_invented' }],
    ['an event was read', { hasReadEvent: true }],
    ['it is a stream of events, in which the library hides signs of life', { contentType: 'text/event-stream' }],
    ['the kind of the stream is written in another way', { contentType: 'Text/Event-Stream; charset=utf-8' }],
  ])('an answer without a message can be from Claude when %s', (_name, change) => {
    expect(canBeFromClaude({ ...PAGE_OF_A_NETWORK, ...change })).toBe(true)
  })

  test('a page of a network, or an answer that does not say what it is, cannot be from Claude', () => {
    expect(canBeFromClaude(PAGE_OF_A_NETWORK)).toBe(false)
    expect(canBeFromClaude({ ...PAGE_OF_A_NETWORK, contentType: null })).toBe(false)
  })

  test.each(['unknown cause', 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_SOCKET', 'EPIPE'])(
    'when it is not known what Claude did, the highest possible price stays: %s',
    (cause) => {
      expect(decideAfterFailedCall(failedWith(null, { cause }))).toEqual({
        isReservationKept: true,
        answer: CLAUDE_DID_NOT_ANSWER,
        answerForTheRest: null,
      })
    },
  )
})

describe('when time ran out or Claude broke off while it answered', () => {
  test.each([
    ['the server says so with 408', failedWith(408)],
    ['the server says so with 504', failedWith(504)],
    ['the server says so in words, whatever the number is', failedWith(500, { type: 'timeout_error' })],
    ['the time limit of this tool is over', failedWith(null, { cause: NO_ANSWER_IN_TIME })],
    ['Claude reports an error after the answer began', failedWith(null, { type: 'overloaded_error' })],
  ])('the highest possible price stays and nothing else is sent now: %s', (_name, failedCall) => {
    expect(decideAfterFailedCall(failedCall)).toEqual({
      isReservationKept: true,
      answer: CLAUDE_DID_NOT_ANSWER,
      answerForTheRest: CLAUDE_NOT_REACHED,
    })
  })
})

describe('when the spending limit at Anthropic is reached', () => {
  test.each([
    'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.',
    'You have reached your specified workspace API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.',
  ])('no conversation is blamed, nothing is stored, and the page names the reason: %s', (message) => {
    expect(decideAfterFailedCall(failedWith(400, { message }))).toEqual({
      isReservationKept: false,
      answer: SPENDING_LIMIT_AT_ANTHROPIC,
      answerForTheRest: SPENDING_LIMIT_AT_ANTHROPIC,
    })
    expect(SPENDING_LIMIT_AT_ANTHROPIC.reason).toContain('spending limit at Anthropic')
    expect(mustStore(SPENDING_LIMIT_AT_ANTHROPIC)).toBe(false)
  })

  test('other words, also when they come later in the message, still belong to the conversation', () => {
    const message = 'messages.0: "You have reached your specified API usage limits" is not allowed'
    expect(decideAfterFailedCall(failedWith(400, { message })).answer).toEqual(CONVERSATION_REFUSED)
  })
})

describe('a refusal is blamed on the conversation only when Claude answered a later one', () => {
  const CHECKED: FinderAnswer = { outcome: 'checked', found: [] }
  const PAID: FinderAnswer = { outcome: 'failed', reason: 'Wrong format', isPaid: true }
  const judge = (answers: FinderAnswer[]) =>
    judgeRefusals(answers.map((answer) => ({ thread: makeThread('When is the visit?'), answer }))).map(
      ({ answer }) => answer,
    )

  test.each([
    ['nothing was answered', [CONVERSATION_REFUSED, CONVERSATION_REFUSED]],
    ['the only conversation was refused', [CONVERSATION_REFUSED]],
    ['the service ended in the middle of the visit', [CHECKED, CONVERSATION_REFUSED, CLAUDE_NOT_REACHED]],
  ])('not when %s', (_name, answers) => {
    const judged = judge(answers)
    expect(judged).toEqual(
      answers.map((answer) => (answer === CONVERSATION_REFUSED ? REFUSED_FOR_UNKNOWN_REASON : answer)),
    )
    expect(mustStore(REFUSED_FOR_UNKNOWN_REASON)).toBe(false)
  })

  test.each([
    ['a good answer', CHECKED],
    ['an answer that cost money and cannot be used', PAID],
  ])('and %s to a later one shows it', (_name, later) => {
    const answers = [CONVERSATION_REFUSED, later]
    expect(judge(answers)).toEqual(answers)
  })
})

describe('an error of the library', () => {
  test('becomes plain values, and what is missing or strange is left out', () => {
    const parts = { status: 400, type: 'invalid_request_error', apiMessage: 'Too much' }
    expect(readFailedCall(Object.assign(new Error('400 Too much'), parts), 'unknown cause')).toEqual({
      status: 400,
      cause: 'unknown cause',
      type: 'invalid_request_error',
      message: 'Too much',
    })
    const strange = Object.assign(new Error('Strange'), { status: '400', type: 7, apiMessage: 7 })
    expect(readFailedCall(strange, 'EPIPE')).toEqual(failedWith(null, { cause: 'EPIPE' }))
    expect(readFailedCall('only a text', 'unknown cause')).toEqual(failedWith(null))
  })
})

describe('the reserved price', () => {
  const price = { inputCentsPerMillion: 1_000_000, outputCentsPerMillion: 0, largeRequest: null }
  const NO_TOKENS = { input: 0, output: 0 }

  test('becomes the real one when Claude told what it used, also after a failure', () => {
    const tokens = { input: 3, output: 1 }
    const corrected = { tokens, cents: -7 }
    expect(correctReservedPrice({ highestCents: 10, tokens, isReservationKept: true }, price)).toEqual(corrected)
    expect(correctReservedPrice({ highestCents: 10, tokens, isReservationKept: false }, price)).toEqual(corrected)
  })

  test('and what became of its correction are told in the log only when something is special', () => {
    expect(describeCorrection({ outcome: 'saved' })).toBeNull()
    expect(describeCorrection({ outcome: 'failed', reason: 'The disk is full' })).toMatch(
      /highest possible price stays counted. The disk is full$/,
    )
    const gone = describeCorrection({ outcome: 'person-is-gone' })
    expect(gone).toMatch(/person was deleted.*the sum for everybody has the real price/)
    expect(gone).not.toContain('stays counted')
  })

  test('is named in the log when the real one is higher, and only then', () => {
    expect(describePriceAboveReserved({ highestCents: 4, change: { cents: 1.5 } })).toBe(
      'A check with Claude cost 5.5000 US cents, more than the 4.0000 that were counted before it',
    )
    expect(describePriceAboveReserved({ highestCents: 4, change: { cents: 0 } })).toBeNull()
    expect(describePriceAboveReserved({ highestCents: 4, change: { cents: -3 } })).toBeNull()
    expect(describePriceAboveReserved({ highestCents: 4, change: null })).toBeNull()
  })

  test('is given back when nothing was paid, and stays when nobody knows', () => {
    const unknown = { highestCents: 10, tokens: undefined }
    const givenBack = { tokens: NO_TOKENS, cents: -10 }
    expect(correctReservedPrice({ ...unknown, isReservationKept: false }, price)).toEqual(givenBack)
    expect(correctReservedPrice({ ...unknown, isReservationKept: true }, price)).toBeNull()
  })
})
