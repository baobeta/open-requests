import type { MarkedText } from './highlight.ts'
import { ignoringSpacesAndCapitals } from './questions.ts'
import { withPlainQuotationMarks } from './quotes.ts'

type Place = { start: number; end: number }

type ComparableText = { text: string; places: Place[] }

const SHORTEST_WRAPPED_LINE = 60
const LETTER_WITH_ACCENTS = /\P{M}\p{M}*|\p{M}+/gu
const LINE = /[^\n]+/g
const SENTENCE_END = /[.!?:;][^\p{L}\p{N}]*$/u
const STARTS_SMALL = /^[^\p{L}\p{N}]*\p{Ll}/u
const NOT_INSIDE_WORD_BEFORE = '(?<![\\p{L}\\p{N}]|\\d[.,])'
const NOT_INSIDE_WORD_AFTER = '(?![\\p{L}\\p{N}]|[.,]\\d)'

const makeComparable = (written: string): ComparableText => {
  const letters = [...written.matchAll(LETTER_WITH_ACCENTS)].flatMap(({ 0: letter, index }) =>
    [...withPlainQuotationMarks(letter).toLowerCase().replace(/\s/g, ' ')].flatMap((character) =>
      Array.from({ length: character.length }, (_, unit) => ({
        unit: character.charAt(unit),
        start: index,
        end: index + letter.length,
      })),
    ),
  )
  const withSingleSpaces = letters.filter(({ unit }, index) => unit !== ' ' || letters[index - 1]?.unit !== ' ')
  return {
    text: withSingleSpaces.map(({ unit }) => unit).join(''),
    places: withSingleSpaces.map(({ start, end }) => ({ start, end })),
  }
}

const findMatches = (text: string, words: string): Place[] => {
  const pattern = words.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')
  const before = /^[\p{L}\p{N}]/u.test(words) ? NOT_INSIDE_WORD_BEFORE : ''
  const after = /[\p{L}\p{N}]$/u.test(words) ? NOT_INSIDE_WORD_AFTER : ''
  const wholeWords = [...text.matchAll(new RegExp(before + pattern + after, 'gu'))]
  const matches = wholeWords.length > 0 ? wholeWords : [...text.matchAll(new RegExp(pattern, 'gu'))]
  return matches.map(({ index }) => ({ start: index, end: index + words.length }))
}

const findQuotes = (written: string, quote: string): Place[] => {
  const words = ignoringSpacesAndCapitals(withPlainQuotationMarks(quote))
  if (words === '') return []
  const { text, places } = makeComparable(written)
  return findMatches(text, words).flatMap(({ start, end }) => {
    const first = places[start]
    const last = places[end - 1]
    return first && last ? [{ start: first.start, end: last.end }] : []
  })
}

const goesOnInNextLine = (line: string, nextLine: string): boolean =>
  !SENTENCE_END.test(line) && (STARTS_SMALL.test(nextLine) || line.length >= SHORTEST_WRAPPED_LINE)

const findParagraphs = (written: string): Place[] => {
  const lines = [...written.matchAll(LINE)]
  const startsParagraph = lines.map(({ 0: line, index }, position) => {
    const previous = lines[position - 1]
    if (!previous) return true
    const isNextLine = previous.index + previous[0].length + 1 === index
    return !isNextLine || !goesOnInNextLine(previous[0], line)
  })
  const starts = lines.filter((_, position) => startsParagraph[position]).map(({ index }) => index)
  const ends = lines
    .filter((_, position) => startsParagraph[position + 1] ?? true)
    .map(({ 0: line, index }) => index + line.length)
  return starts.map((start, position) => ({ start, end: ends[position] ?? written.length }))
}

export const findPassages = (written: string, quote: string): MarkedText[] => {
  const paragraphs = findParagraphs(written)
  const passages = findQuotes(written, quote).map((place) => {
    const touched = paragraphs.filter(({ start, end }) => start < place.end && end > place.start)
    return { ...place, from: touched[0]?.start ?? place.start, to: touched.at(-1)?.end ?? place.end }
  })
  return passages
    .filter(({ from }, index) => from !== passages[index - 1]?.from)
    .map(({ start, end, from, to }) => ({
      before: written.slice(from, start),
      question: written.slice(start, end),
      after: written.slice(end, to),
    }))
}
