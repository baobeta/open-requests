import { explainReachedLimit, nameDayOfSpending, type AiFinder, type TokensUsed } from '@open-requests/core/aiSpending'
import {
  correctReservedPrice,
  decideAfterFailedCall,
  describePriceAboveReserved,
  planCall,
  reportUncorrectedPrice,
} from '@open-requests/core/claudeCall'
import type { Thread } from '@open-requests/core/mail'
import type { FailedAnswer, FinderAnswer } from '@open-requests/core/questions'
import { reportFailedCheck } from '@open-requests/core/threadChecks'
import type { HighestPrice, Spending } from '@open-requests/store/people'
import { describeFailedCall } from './failedCall.ts'
import type { createFinder } from './finders.ts'

export type AiBudget = {
  aiFinder: AiFinder
  spending: Spending
  openReservations: Set<HighestPrice>
  readCurrentTime: () => Date
  reportFailure: (line: string) => void
}

export const createLimitedFinder =
  (
    makeFinder: typeof createFinder,
    { aiFinder, spending, openReservations, readCurrentTime, reportFailure }: AiBudget,
  ): typeof createFinder =>
  (finderName, reportTokens) => {
    const runningCalls = new Set<Promise<FinderAnswer>>()
    let answerForTheRest: FailedAnswer | null = null
    let latestStart: Promise<unknown> = Promise.resolve()

    const askWithReservation = async (thread: Thread, reserved: HighestPrice): Promise<FinderAnswer> => {
      const used: TokensUsed[] = []
      let isReservationKept = false
      try {
        if (answerForTheRest) return answerForTheRest
        isReservationKept = true
        return await makeFinder(finderName, (tokens) => used.push(tokens))(thread)
      } catch (error) {
        const failedCall = describeFailedCall(error)
        reportFailure(reportFailedCheck(failedCall))
        const next = decideAfterFailedCall(failedCall)
        isReservationKept = next.isReservationKept
        answerForTheRest ??= next.answerForTheRest
        return next.answer
      } finally {
        const [tokens] = used
        if (tokens) reportTokens(tokens)
        const change = correctReservedPrice({ highestCents: reserved.cents, tokens, isReservationKept }, aiFinder.price)
        const surprise = describePriceAboveReserved({ highestCents: reserved.cents, change })
        if (surprise !== null) reportFailure(surprise)
        const corrected = change && (await spending.add({ ...reserved, ...change }))
        if (corrected?.outcome === 'failed') reportFailure(reportUncorrectedPrice(corrected))
      }
    }

    const run = (thread: Thread, reserved: HighestPrice): Promise<FinderAnswer> => {
      openReservations.add(reserved)
      const call = askWithReservation(thread, reserved).finally(() => {
        openReservations.delete(reserved)
        runningCalls.delete(call)
      })
      runningCalls.add(call)
      return call
    }

    const start = async (thread: Thread): Promise<{ answer: FinderAnswer | Promise<FinderAnswer> }> => {
      if (answerForTheRest) return { answer: answerForTheRest }
      const plan = planCall(thread, aiFinder)
      if (plan.outcome === 'failed') return { answer: plan }
      const price = { day: nameDayOfSpending(readCurrentTime()), finder: finderName, cents: plan.highestCents }
      const callsBefore = [...runningCalls]
      const reserved = await spending.reserve(price, aiFinder)
      if (reserved.outcome === 'reserved') return { answer: run(thread, price) }
      if (reserved.outcome === 'failed') return { answer: reserved }
      if (callsBefore.length === 0) {
        const spent = await spending.readCents(price.day)
        if (spent.outcome === 'failed') return { answer: spent }
        return { answer: explainReachedLimit(price, spent, [...openReservations], aiFinder) }
      }
      await Promise.race(callsBefore)
      return start(thread)
    }

    return async (thread) => {
      const started = latestStart.then(() => start(thread))
      latestStart = started.catch(() => {})
      return (await started).answer
    }
  }
