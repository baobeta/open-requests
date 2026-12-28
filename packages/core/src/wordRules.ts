import { isOutside, type Thread } from './mail.ts'
import type { FoundQuestion } from './questions.ts'

const sentencesEndingInQuestionMark = (text: string): string[] =>
  (text.match(/[^.!?\n]+\?/g) ?? []).map((sentence) => sentence.trim())

export const findWithWordRules = ({ emails }: Thread): FoundQuestion[] =>
  emails.flatMap(({ id, from, body }, index) => {
    if (!isOutside(from)) return []
    const firmRepliedLater = emails.slice(index + 1).some((later) => !isOutside(later.from))
    return sentencesEndingInQuestionMark(body).map((quote): FoundQuestion => ({
      emailId: id,
      quote,
      status: firmRepliedLater ? 'answered' : 'open',
    }))
  })
