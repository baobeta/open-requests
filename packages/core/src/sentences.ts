import type { MarkedText } from './highlight.ts'
import { passageFinderFor } from './passage.ts'
import { TITLES } from './personNames.ts'
import { wordList, type Place } from './phrases.ts'
import { ANY_MONTH } from './timeWords.ts'

type Boundary = { end: number; nextStart: number }

const SHORT_WORDS_WITH_A_STOP = wordList('etc ca bzw evtl inkl incl approx resp vs')
const SENTENCE_BOUNDARY = /([.!?…]+["'”’»)]*)\s+(?=["'“„«(]*\p{Lu})|\s*\|\s*/gu
const STOP_INSIDE_SENTENCE = new RegExp(`(?<!\\p{L})(?:${TITLES}|${SHORT_WORDS_WITH_A_STOP}|\\p{L})$`, 'iu')
const DAY_AT_END = /(?<!\d)\d{1,2}$/u
const MONTH_AT_START = new RegExp(`^(?:${ANY_MONTH})(?!\\p{L})`, 'iu')
const LONGEST_WORD_BEFORE_STOP = 12

const findBoundaries = (text: string): Boundary[] =>
  [...text.matchAll(SENTENCE_BOUNDARY)].flatMap(({ 0: written, 1: marks = '', index }) => {
    const nextStart = index + written.length
    const before = text.slice(Math.max(0, index - LONGEST_WORD_BEFORE_STOP), index)
    const isInside =
      marks === '.' &&
      (STOP_INSIDE_SENTENCE.test(before) ||
        (DAY_AT_END.test(before) && MONTH_AT_START.test(text.slice(nextStart, nextStart + LONGEST_WORD_BEFORE_STOP))))
    return isInside ? [] : [{ end: index + marks.length, nextStart }]
  })

const cutToSentence = ({ before, question, after }: MarkedText): MarkedText => {
  const boundaries = findBoundaries(before + question + after)
  const questionEnd = before.length + question.length
  const start = Math.max(
    0,
    ...boundaries.map(({ nextStart }) => nextStart).filter((nextStart) => nextStart <= before.length),
  )
  const end = boundaries.map((boundary) => boundary.end).find((boundaryEnd) => boundaryEnd >= questionEnd)
  return {
    before: before.slice(start),
    question,
    after: end === undefined ? after : after.slice(0, end - questionEnd),
  }
}

export const sentenceFinderFor = (written: string): ((place: Place) => MarkedText) => {
  const findPassage = passageFinderFor(written)
  return (place) => cutToSentence(findPassage(place))
}
