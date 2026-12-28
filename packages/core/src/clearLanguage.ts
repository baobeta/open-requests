import { withoutAddresses } from './addresses.ts'
import { LANGUAGES, type Language } from './languages.ts'
import { LETTERS_OF_ONE_LANGUAGE, SMALL_WORDS, SMALL_WORDS_OF_OTHER_LANGUAGES } from './smallWords.ts'
import { wordsIn } from './words.ts'

const MINIMUM_SIGNS_OF_CLEAR_LANGUAGE = 5
const MINIMUM_SIGNS_OF_POSSIBLE_LANGUAGE = 3
const MINIMUM_LEAD = 4

const WORD_WITHOUT_CAPITAL = /(?<![\p{L}\p{N}])\p{Ll}\p{L}*/gu

const SIGNS_OF_LANGUAGES = LANGUAGES.map((language) => ({
  language,
  ownWords: SMALL_WORDS[language].filter((word) =>
    LANGUAGES.every((other) => other === language || !SMALL_WORDS[other].includes(word)),
  ),
  ownLetters: Array.from(LETTERS_OF_ONE_LANGUAGE[language] ?? ''),
}))

const WORDS_OF_ONLY_OTHER_LANGUAGES = SMALL_WORDS_OF_OTHER_LANGUAGES.flat().filter((word) =>
  LANGUAGES.every((language) => !SMALL_WORDS[language].includes(word)),
)

type LanguageSigns = { language: Language; signs: number }

type FoundSigns = { strongestFirst: LanguageSigns[]; signsOfOtherLanguages: number }

const findSigns = (text: string): FoundSigns => {
  const written = withoutAddresses(text)
  const differentWords = [...new Set(wordsIn(written))]
  const wordsWithoutCapital = new Set(written.match(WORD_WITHOUT_CAPITAL) ?? [])
  const hasLetterOf = (ownLetters: string[], word: string): boolean =>
    wordsWithoutCapital.has(word) && ownLetters.some((letter) => word.includes(letter))
  return {
    strongestFirst: SIGNS_OF_LANGUAGES.map(({ language, ownWords, ownLetters }) => ({
      language,
      signs: differentWords.filter((word) => ownWords.includes(word) || hasLetterOf(ownLetters, word)).length,
    })).toSorted((first, second) => second.signs - first.signs),
    signsOfOtherLanguages: differentWords.filter((word) => WORDS_OF_ONLY_OTHER_LANGUAGES.includes(word)).length,
  }
}

export const findClearLanguage = (text: string): Language | null => {
  const { strongestFirst, signsOfOtherLanguages } = findSigns(text)
  const [best, second] = strongestFirst
  if (!best || !second) return null
  const isClear =
    best.signs >= MINIMUM_SIGNS_OF_CLEAR_LANGUAGE &&
    best.signs >= Math.max(second.signs, signsOfOtherLanguages) * MINIMUM_LEAD
  return isClear ? best.language : null
}

export const findPossibleLanguages = (text: string): Language[] => {
  const { strongestFirst, signsOfOtherLanguages } = findSigns(text)
  const mostSigns = strongestFirst[0]?.signs ?? 0
  const hasEnoughSigns =
    mostSigns >= MINIMUM_SIGNS_OF_POSSIBLE_LANGUAGE && mostSigns >= signsOfOtherLanguages * MINIMUM_LEAD
  return hasEnoughSigns ? strongestFirst.filter(({ signs }) => signs > 0).map(({ language }) => language) : []
}
