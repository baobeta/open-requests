import type { Case } from '../core/case.ts'
import { repliesWithMarks } from './repliesWithMarks.ts'
import { repliesWithoutMarks } from './repliesWithoutMarks.ts'

export const repeatedMailCases: Case[] = [...repliesWithMarks, ...repliesWithoutMarks]
