import { blindCases } from '../cases/blind.ts'
import { earlierHiddenCases } from '../cases/earlierHidden.ts'
import { practiceCases } from '../cases/practice.ts'
import type { Case } from '../core/case.ts'

const caseSets: Record<string, Case[]> = {
  practice: practiceCases,
  earlier: earlierHiddenCases,
  blind: blindCases,
}

export const readCaseSet = (name: string): Case[] => {
  const cases = caseSets[name]
  if (!cases) throw new Error(`Unknown set: ${name}`)
  return cases
}
