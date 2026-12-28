import { describe, expect, test } from 'vite-plus/test'
import { findPriceOfModel, MODELS_WITH_PRICE } from './aiSpending.ts'
import { inventedPeople, makeCase } from './case.ts'
import {
  CLAUDE_NOT_REACHED,
  CONVERSATION_REFUSED,
  CONVERSATION_TOO_LONG,
  correctReservedPrice,
  decideAfterFailedCall,
  planCall,
  PRICE_ABOVE_LIMIT,
} from './claudeCall.ts'
import { countBytes, describeThread, LONGEST_CONVERSATION_IN_BYTES, LONGEST_REPLY_IN_TOKENS } from './claudePrompt.ts'
import { THREAD_NOT_CHECKED } from './threadChecks.ts'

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

describe('after a call that failed', () => {
  test.each([400, 413])(
    'the answer %i belongs to the conversation: free, kept for today, and the others go on',
    (status) => {
      expect(decideAfterFailedCall({ status, cause: 'unknown cause' })).toEqual({
        isReservationKept: false,
        isClaudeReachable: true,
        answer: CONVERSATION_REFUSED,
      })
      expect(CONVERSATION_REFUSED).toMatchObject({ isRefused: true })
    },
  )

  test.each([401, 402, 403, 404, 408, 429, 500, 503, 529])(
    'the answer %i belongs to the service: free, and nothing else is sent now',
    (status) => {
      expect(decideAfterFailedCall({ status, cause: 'unknown cause' })).toEqual({
        isReservationKept: false,
        isClaudeReachable: false,
        answer: CLAUDE_NOT_REACHED,
      })
    },
  )

  test.each(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'SELF_SIGNED_CERT_IN_CHAIN'])(
    'without a connection nothing was sent, so nothing is paid: %s',
    (cause) => {
      expect(decideAfterFailedCall({ status: null, cause })).toEqual({
        isReservationKept: false,
        isClaudeReachable: false,
        answer: CLAUDE_NOT_REACHED,
      })
    },
  )

  test.each(['unknown cause', 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_SOCKET', 'EPIPE'])(
    'when it is not known what Claude did, the highest possible price stays: %s',
    (cause) => {
      expect(decideAfterFailedCall({ status: null, cause })).toEqual({
        isReservationKept: true,
        isClaudeReachable: true,
        answer: THREAD_NOT_CHECKED,
      })
    },
  )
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

  test('is given back when nothing was paid, and stays when nobody knows', () => {
    const unknown = { highestCents: 10, tokens: undefined }
    const givenBack = { tokens: NO_TOKENS, cents: -10 }
    expect(correctReservedPrice({ ...unknown, isReservationKept: false }, price)).toEqual(givenBack)
    expect(correctReservedPrice({ ...unknown, isReservationKept: true }, price)).toBeNull()
  })
})
