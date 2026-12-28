import { withoutAddresses } from './addresses.ts'
import { LANGUAGES, type Language } from './languages.ts'
import { LETTERS_OF_ONE_LANGUAGE, SMALL_WORDS, SMALL_WORDS_OF_OTHER_LANGUAGES } from './smallWords.ts'
import { wordsIn } from './words.ts'

const MINIMUM_SIGNS = 5
const MINIMUM_SHARE_OF_KNOWN_WORDS = 0.25
const MINIMUM_LEAD = 4

const WORD_WITHOUT_CAPITAL = /(?<![\p{L}\p{N}])\p{Ll}\p{L}*/gu

type KnownWords = { language: Language | null; smallWords: string[]; ownLetters: string[] }

const KNOWN_WORDS: KnownWords[] = [
  ...LANGUAGES.map((language) => ({
    language,
    smallWords: SMALL_WORDS[language],
    ownLetters: [...(LETTERS_OF_ONE_LANGUAGE[language] ?? '')],
  })),
  ...SMALL_WORDS_OF_OTHER_LANGUAGES.map((smallWords) => ({ language: null, smallWords, ownLetters: [] })),
]

const SIGNS_OF_LANGUAGES = KNOWN_WORDS.map((known) => ({
  ...known,
  ownWords: known.smallWords.filter((word) =>
    KNOWN_WORDS.every((other) => other === known || !other.smallWords.includes(word)),
  ),
}))

export const findClearLanguage = (text: string): Language | null => {
  const written = withoutAddresses(text).normalize('NFC')
  const words = wordsIn(written)
  const differentWords = [...new Set(words)]
  const wordsWithoutCapital = new Set(written.match(WORD_WITHOUT_CAPITAL) ?? [])
  const hasLetterOf = (ownLetters: string[], word: string): boolean =>
    wordsWithoutCapital.has(word) && ownLetters.some((letter) => word.includes(letter))
  const [best, second] = SIGNS_OF_LANGUAGES.map(({ language, smallWords, ownWords, ownLetters }) => ({
    language,
    signs: differentWords.filter((word) => ownWords.includes(word) || hasLetterOf(ownLetters, word)).length,
    knownWordCount: words.filter((word) => smallWords.includes(word) || hasLetterOf(ownLetters, word)).length,
  })).toSorted((first, other) => other.signs - first.signs)
  if (!best || !second) return null
  const isClear =
    best.signs >= MINIMUM_SIGNS &&
    best.signs >= second.signs * MINIMUM_LEAD &&
    best.knownWordCount >= words.length * MINIMUM_SHARE_OF_KNOWN_WORDS
  return isClear ? best.language : null
}
