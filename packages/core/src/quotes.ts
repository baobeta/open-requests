import { ignoringSpacesAndCapitals } from './questions.ts'
import { containsWords, withoutHiddenCharacters, wordsIn } from './words.ts'

export const withPlainQuotationMarks = (text: string): string =>
  withoutHiddenCharacters(text)
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”„]/g, '"')

const QUOTED_WORDS = /"[^"]*"|[«»][^«»]*[«»]/g

export const withoutQuotedWords = (text: string): string => withPlainQuotationMarks(text).replace(QUOTED_WORDS, ' ')

const comparable = (text: string): string => ignoringSpacesAndCapitals(withPlainQuotationMarks(text))

const LONGEST_NUMBER_JOINT = '1,'.length

const endsInNumber = (text: string, end: number): boolean =>
  /\d[.,]?$/.test(text.slice(Math.max(0, end - LONGEST_NUMBER_JOINT), end))

const goesOnWithNumber = (text: string, start: number): boolean =>
  /^[.,]?\d/.test(text.slice(start, start + LONGEST_NUMBER_JOINT))

const cutsNumberAt = (text: string, start: number, end: number): boolean => {
  const cutsStart = endsInNumber(text, start) && /\d/.test(text.charAt(start))
  const cutsEnd = endsInNumber(text, end) && goesOnWithNumber(text, end)
  return cutsStart || cutsEnd
}

const hasUncutQuote = (text: string, quote: string): boolean => {
  let start = text.indexOf(quote)
  while (start >= 0 && cutsNumberAt(text, start, start + quote.length)) start = text.indexOf(quote, start + 1)
  return start >= 0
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
