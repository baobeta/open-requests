import {
  AI_LIMIT_REACHED,
  calculateCents,
  mayCheckWithAi,
  nameDayOfSpending,
  SPENDING_NOT_SAVED,
  type AiFinder,
  type TokensUsed,
} from '@open-requests/core/aiSpending'
import { countMostTokens } from '@open-requests/core/claudePrompt'
import type { Spending } from '@open-requests/store/people'
import type { createFinder } from './finders.ts'

export type AiBudget = { aiFinder: AiFinder; spending: Spending; readCurrentTime: () => Date }

export const createLimitedFinder =
  (makeFinder: typeof createFinder, { aiFinder, spending, readCurrentTime }: AiBudget): typeof createFinder =>
  (finderName, reportTokens) => {
    let isEveryCostSaved = true

    const noteCost = async (day: string, tokens: TokensUsed): Promise<void> => {
      reportTokens(tokens)
      const cents = calculateCents(tokens, aiFinder.price)
      const added = await spending.add({ day, finder: finderName, tokens, cents })
      if (added.outcome === 'failed') isEveryCostSaved = false
    }

    return async (thread) => {
      if (!isEveryCostSaved) return SPENDING_NOT_SAVED
      const day = nameDayOfSpending(readCurrentTime())
      const spent = await spending.readCents(day)
      if (spent.outcome === 'failed') return spent
      if (!mayCheckWithAi(spent, aiFinder)) return AI_LIMIT_REACHED
      const used: TokensUsed[] = []
      const findQuestions = makeFinder(finderName, (tokens) => used.push(tokens))
      try {
        return await findQuestions(thread)
      } catch (error) {
        if (used.length === 0) used.push(countMostTokens(thread))
        throw error
      } finally {
        for (const tokens of used) await noteCost(day, tokens)
      }
    }
  }
