import { EVENTS } from './eventWords.ts'
import { LANGUAGES, type Language } from './languages.ts'
import { wholeWords, wordsBetween, WORDS_THAT_END_A_PHRASE } from './phrases.ts'
import { REFUSAL_WORDS } from './refusalWords.ts'

export type Place = { start: number; end: number }

type LanguageRules = {
  events: RegExp[]
  eventsOnlyWithPromise: RegExp
  promiseToReader: RegExp
  sentenceEnd: RegExp
  conjunction: RegExp
  promise: RegExp
  refusal: RegExp
  negationAtEnd: RegExp
  linkFromRefusal: RegExp
  linkToRefusal: RegExp
}

const MOST_WORDS_BEFORE_EVENT = 5
const MOST_WORDS_NEXT_TO_REFUSAL = 12
const MOST_SMALL_WORDS = 3
const LONGEST_PART = 300
const EVENT = '▮'
const REST_OF_FIRST_PART = /^(?:\s+(?:of|des|der|du|de|del|van)\s[^.,;:!?\n]*)?,/iu
const STARTS_SENTENCE = /(?:^|[.;:!?\n])\s*$/u

const oneOf = (...patterns: string[]): string => patterns.filter((pattern) => pattern !== '').join('|')

const wordsExcept = (most: number, stopWords: string): string =>
  `(?:(?!(?:${stopWords})(?!\\p{L}))(?:[\\p{L}\\p{N}-]{1,40}|${EVENT})(?:\\s+|')){0,${most}}`

const wordsBeforeEvent = wordsBetween(MOST_WORDS_BEFORE_EVENT, WORDS_THAT_END_A_PHRASE)

const eventsOf = (language: Language): RegExp[] => {
  const { before, until, meetings, otherEvents, wholePhrases } = EVENTS[language]
  return [
    wholeWords(`(?:${before})\\s+${wordsBeforeEvent}(?:${meetings}|${otherEvents})`),
    wholeWords(`(?:${until})\\s+${wordsBeforeEvent}(?:${meetings})`),
    wholeWords(wholePhrases),
  ]
}

const rulesOf = (language: Language): LanguageRules => {
  const words = REFUSAL_WORDS[language]
  const wordsInContent = wordsExcept(
    MOST_WORDS_NEXT_TO_REFUSAL,
    oneOf(words.conjunctions, words.promises, words.wordsOfDoubtOrDelay),
  )
  const wordsInRefusal = wordsExcept(
    MOST_WORDS_NEXT_TO_REFUSAL,
    oneOf(words.conjunctions, words.promises, words.wordsOfDoubtOrDelay, words.otherVerbs),
  )
  const smallWords = `(?:(?:${words.smallWords})(?:\\s+|')){0,${MOST_SMALL_WORDS}}`
  const frame = words.opensFrame === '' ? '' : `(?:${words.opensFrame})\\s+${wordsInRefusal}?`
  const refusal = `${frame}(?:${words.cannot})(?:\\s+${EVENT})?\\s+${smallWords}(?:${words.verbsOfPromising})`
  const content = `${smallWords}(?:${words.beforeContent})(?:\\s+|')(?:${wordsInContent}?(?:${words.promises})\\s+)?${wordsInContent}`
  return {
    events: eventsOf(language),
    eventsOnlyWithPromise: wholeWords(
      `(?:${EVENTS[language].onlyWithPromise})\\s+${wordsBeforeEvent}(?:${EVENTS[language].meetings}|${EVENTS[language].otherEvents})`,
    ),
    promiseToReader: new RegExp(`(?<!\\p{L})(?:${EVENTS[language].promisesToReader})(?!\\p{L})`, 'iu'),
    sentenceEnd: new RegExp(`[.;:!?()\\n]|\\s[-–—]\\s|,(?!\\s+(?:${words.beforeContent})(?!\\p{L}))`, 'u'),
    conjunction: wholeWords(words.conjunctions),
    promise: new RegExp(`(?<!\\p{L})(?:${words.promises})(?!\\p{L})`, 'iu'),
    refusal: wholeWords(oneOf(refusal, words.otherRefusals)),
    negationAtEnd: new RegExp(`\\p{L}'?\\s+(?:${words.negation})\\s+$`, 'iu'),
    linkFromRefusal: new RegExp(`^(?:\\s+${wordsInRefusal}|,?\\s+${content})$`, 'iu'),
    linkToRefusal: new RegExp(`^\\s+${wordsInRefusal}$`, 'iu'),
  }
}

const RULES = LANGUAGES.map(rulesOf)

const isNegatedItself = (partBefore: string, { conjunction, promise, negationAtEnd }: LanguageRules): boolean => {
  const clauses = partBefore.split(conjunction)
  return negationAtEnd.test(clauses.at(-1) ?? '') && !clauses.slice(0, -1).some((clause) => promise.test(clause))
}

const isRefused = (text: string, { start, end }: Place, rules: LanguageRules): boolean => {
  const textBefore = text.slice(Math.max(0, start - LONGEST_PART), start)
  const partBefore = textBefore.split(rules.sentenceEnd).at(-1) ?? ''
  if (isNegatedItself(partBefore, rules)) return true
  const following = text.slice(end, end + LONGEST_PART)
  const isAtStart = STARTS_SENTENCE.test(textBefore) || (partBefore.split(rules.conjunction).at(-1) ?? '').trim() === ''
  const [partAfter = ''] = (isAtStart ? following.replace(REST_OF_FIRST_PART, '') : following).split(rules.sentenceEnd)
  const part = `${partBefore}${EVENT}${partAfter}`
  const event = partBefore.length
  return [...part.matchAll(rules.refusal)].some(({ 0: refusal, index }) => {
    const endOfRefusal = index + refusal.length
    if (endOfRefusal <= event) return rules.linkFromRefusal.test(part.slice(endOfRefusal, event))
    return index <= event || (isAtStart && rules.linkToRefusal.test(part.slice(event + EVENT.length, index)))
  })
}

const placesOf = (text: string, pattern: RegExp): Place[] =>
  [...text.matchAll(pattern)].map(({ 0: found, index }) => ({ start: index, end: index + found.length }))

const isInPromise = (text: string, { start, end }: Place, rules: LanguageRules): boolean => {
  const clausesIn = (part: string): string[] => part.split(rules.sentenceEnd).flatMap((rest) => rest.split(rules.conjunction))
  const clauseBefore = clausesIn(text.slice(Math.max(0, start - LONGEST_PART), start)).at(-1) ?? ''
  const [clauseAfter = ''] = clausesIn(text.slice(end, end + LONGEST_PART))
  return rules.promiseToReader.test(`${clauseBefore}${EVENT}${clauseAfter}`)
}

export const findPromisedEvents = (text: string): Place[] =>
  RULES.flatMap((rules) =>
    [
      ...rules.events.flatMap((event) => placesOf(text, event)),
      ...placesOf(text, rules.eventsOnlyWithPromise).filter((place) => isInPromise(text, place, rules)),
    ].filter((place) => !isRefused(text, place, rules)),
  )
