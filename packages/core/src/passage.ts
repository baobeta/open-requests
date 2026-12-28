import type { MarkedText } from './highlight.ts'
import type { Place } from './phrases.ts'
import { ignoringSpacesAndCapitals } from './questions.ts'
import { withPlainQuotationMarks } from './quotes.ts'
import { ANY_MONTH } from './timeWords.ts'

type Paragraph = Place & { introduction: Place | null }

type ComparableText = { text: string; places: Place[] }

const LETTER_WITH_ACCENTS = /\P{M}\p{M}*|\p{M}+/gu
const LINE = /[^\n]+/g
const SENTENCE_END = /[.!?;][^\p{L}\p{N}]*$/u
const HEADING_END = /:[^\p{L}\p{N}]*$/u
const LIST_MARK = new RegExp(
  `^[\\s>]*(?:[-–—*+•‣◦·]|\\(?\\d{1,2}\\)|\\(?\\p{L}\\)|\\d{1,2}\\.(?!\\s*(?:${ANY_MONTH})(?!\\p{L})))\\s`,
  'iu',
)
const LEFT_OUT = '\n…\n'
const NOT_INSIDE_WORD_BEFORE = '(?<![\\p{L}\\p{N}]|\\d[.,])'
const NOT_INSIDE_WORD_AFTER = '(?![\\p{L}\\p{N}]|[.,]\\d)'

const makeComparable = (written: string): ComparableText => {
  const letters = [...written.matchAll(LETTER_WITH_ACCENTS)].flatMap(({ 0: letter, index }) =>
    Array.from(withPlainQuotationMarks(letter).toLowerCase().replace(/\s/g, ' ')).flatMap((character) =>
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

export const findQuotePlaces = (written: string, quote: string): Place[] => {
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
  !SENTENCE_END.test(line) && !LIST_MARK.test(nextLine)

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

const laterOf = (first: Place | null, second: Place | null): Place | null =>
  first && second ? (first.start > second.start ? first : second) : (first ?? second)

const addIntroductions = (written: string, paragraphs: Place[]): Paragraph[] => {
  let heading: Place | null = null
  let unfinishedText: Place | null = null
  return paragraphs.map((paragraph) => {
    const text = written.slice(paragraph.start, paragraph.end)
    const isListItem = LIST_MARK.test(text)
    const introduction = isListItem ? laterOf(heading, unfinishedText) : null
    if (HEADING_END.test(text)) heading = paragraph
    if (!isListItem) unfinishedText = SENTENCE_END.test(text) ? null : paragraph
    return { ...paragraph, introduction }
  })
}

const writeBefore = (written: string, introduction: Place | null, from: number, start: number): string => {
  if (introduction === null) return written.slice(from, start)
  const isDirectlyAbove = written.slice(introduction.end, from).trim() === ''
  return isDirectlyAbove
    ? written.slice(introduction.start, start)
    : written.slice(introduction.start, introduction.end) + LEFT_OUT + written.slice(from, start)
}

type Passage = Place & { from: number; to: number; introduction: Place | null }

const findPassageOf = (place: Place, paragraphs: Paragraph[]): Passage => {
  const touched = paragraphs.filter(({ start, end }) => start < place.end && end > place.start)
  const [first] = touched
  return {
    ...place,
    from: first?.start ?? place.start,
    to: touched.at(-1)?.end ?? place.end,
    introduction: first?.introduction ?? null,
  }
}

const writePassage = (written: string, { start, end, from, to, introduction }: Passage): MarkedText => ({
  before: writeBefore(written, introduction, from, start),
  question: written.slice(start, end),
  after: written.slice(end, to),
})

export const passageFinderFor = (written: string): ((place: Place) => MarkedText) => {
  const paragraphs = addIntroductions(written, findParagraphs(written))
  return (place) => writePassage(written, findPassageOf(place, paragraphs))
}

export const findPassages = (written: string, quote: string): MarkedText[] => {
  const paragraphs = addIntroductions(written, findParagraphs(written))
  const passages = findQuotePlaces(written, quote).map((place) => findPassageOf(place, paragraphs))
  return passages
    .filter(({ from }, index) => from !== passages[index - 1]?.from)
    .map((passage) => writePassage(written, passage))
}
