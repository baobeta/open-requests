import { blindCases } from '@open-requests/cases/blind'
import { earlierHiddenCases } from '@open-requests/cases/earlierHidden'
import { practiceCases } from '@open-requests/cases/practice'
import { repeatedMailCases } from '@open-requests/cases/repeatedMail'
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
