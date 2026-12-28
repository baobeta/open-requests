import { blindCases } from '../cases/blind.ts'
import { earlierHiddenCases } from '../cases/earlierHidden.ts'
import { practiceCases } from '../cases/practice.ts'
import { repeatedMailCases } from '../cases/repeatedMail.ts'
import type { Case } from '@open-requests/core/case'

const caseSets: Record<string, Case[]> = {
  practice: practiceCases,
  earlier: earlierHiddenCases,
  blind: blindCases,
  repeated: repeatedMailCases,
}

export const readCaseSet = (name: string): Case[] => {
  const cases = caseSets[name]
  if (!cases) throw new Error(`Unknown set: ${name}`)
  return cases
}
