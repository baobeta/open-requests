import { ignoringSpacesAndCapitals } from './questions.ts'
import { containsWords, withoutHiddenCharacters, wordsIn } from './words.ts'

const withPlainQuotationMarks = (text: string): string =>
  withoutHiddenCharacters(text)
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”„]/g, '"')

const comparable = (text: string): string => ignoringSpacesAndCapitals(withPlainQuotationMarks(text))

const cutsNumberAt = (text: string, start: number, end: number): boolean => {
  const cutsStart = /\d[.,]?$/.test(text.slice(0, start)) && /^\d/.test(text.slice(start, end))
  const cutsEnd = /\d[.,]?$/.test(text.slice(start, end)) && /^[.,]?\d/.test(text.slice(end))
  return cutsStart || cutsEnd
}

const hasUncutQuote = (text: string, quote: string, from = 0): boolean => {
  const start = text.indexOf(quote, from)
  if (start < 0) return false
  return !cutsNumberAt(text, start, start + quote.length) || hasUncutQuote(text, quote, start + 1)
}

export const isQuotedIn = (text: string, quote: string): boolean => {
  const comparableText = comparable(text)
  const comparableQuote = comparable(quote)
  return (
    wordsIn(comparableQuote).length > 0 &&
    containsWords(comparableText, comparableQuote) &&
    hasUncutQuote(comparableText, comparableQuote)
  )
}
