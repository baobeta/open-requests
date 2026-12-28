import type { Case } from '@open-requests/core/case'
import { repliesWithMarks } from './repliesWithMarks.ts'
import { repliesWithoutMarks } from './repliesWithoutMarks.ts'

export const repeatedMailCases: Case[] = [...repliesWithMarks, ...repliesWithoutMarks]
