import { wordList } from './phrases.ts'

const MOST_SPACES = 8
const LETTERS_WITH_TWO_SPELLINGS = /ae|oe|ue|ss|[\s\S]/giu
const DOTS_ABOVE: Record<string, string> = { a: 'ä', o: 'ö', u: 'ü' }
const VOWEL_WITHOUT_DOTS: Record<string, string> = { ä: 'a', ö: 'o', ü: 'u' }

const SMALL_WORDS = wordList(
  'van de der den von zu zur del della dell di da dos das du la le las los ten ter af av bin al el op',
)
const SMALL_WORD_OF_NAME = new RegExp(`^(?:${SMALL_WORDS})$`, 'iu')

const FIRST_WORDS_OF_CLOSING = wordList(`
  thanks thank many best kind warm regards sincerely yours cheers
  danke vielen viele beste mit freundliche herzliche liebe gruß grüße mfg
  merci cordialement bien salutations sincères
  gracias saludos atentamente un muchas
  bedankt dank groet groeten met vriendelijke alvast
  dziękuję pozdrawiam z serdecznie
`)

export const SPACES = `\\s{1,${MOST_SPACES}}`
export const NOT_INSIDE_WORD_BEFORE = "(?<![\\p{L}\\p{N}-]|\\p{L}['’])"
export const NOT_INSIDE_WORD_AFTER = "(?![\\p{L}\\p{N}-]|['’]\\p{L})"

const inOneSpelling = (letter: string): string => {
  if (/[äöü]/iu.test(letter)) return letter
  if (/[‘’ʼ]/u.test(letter)) return "'"
  const withoutAccent = letter.normalize('NFD').replace(/\p{M}/gu, '')
  return withoutAccent.length === letter.length ? withoutAccent : letter
}

const FRENCH_TO_OR_OTHER_LETTER = /(?<!\p{L})[àÀ](?!\p{L})|([^\p{ASCII}])/gu

export const withSimpleLetters = (text: string): string =>
  text.replace(FRENCH_TO_OR_OTHER_LETTER, (written, letter?: string) =>
    letter === undefined ? written : inOneSpelling(letter),
  )

const anyOfLetters = (letters: string[]): string => `[${letters.join('')}]`

const patternOfLetter = (letter: string, needsCapital: boolean): string => {
  if (!/\p{L}/u.test(letter)) return letter.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')
  const small = letter.toLowerCase()
  const withDots = DOTS_ABOVE[small]
  const variants = withDots === undefined ? [small] : [small, withDots]
  const capitals = variants.map((variant) => variant.toUpperCase())
  return anyOfLetters(needsCapital ? capitals : [...variants, ...capitals])
}

const patternOfSpelling = (letters: string, needsCapital: boolean): string => {
  const small = letters.toLowerCase()
  if (small === 'ss' || small === 'ß') return '(?:[sS][sS]|ß)'
  const vowel = VOWEL_WITHOUT_DOTS[small]
  if (vowel !== undefined) return `${patternOfLetter(vowel, needsCapital)}[eE]?`
  if (letters.length === 1) return patternOfLetter(letters, needsCapital)
  const [first = '', second = ''] = letters
  const dotted = DOTS_ABOVE[first.toLowerCase()] ?? ''
  const oneLetter = anyOfLetters(needsCapital ? [dotted.toUpperCase()] : [dotted, dotted.toUpperCase()])
  return `(?:${patternOfLetter(first, needsCapital)}${patternOfLetter(second, false)}|${oneLetter})`
}

export const isSmallWordOfName = (word: string): boolean => SMALL_WORD_OF_NAME.test(word)

export const patternOfNameWord = (word: string): string => {
  const canStartSmall = isSmallWordOfName(word)
  return withSimpleLetters(word).replace(LETTERS_WITH_TWO_SPELLINGS, (letters, position: number) =>
    patternOfSpelling(letters, position === 0 && !canStartSmall),
  )
}

export const inAnyCase = (words: string): string =>
  withSimpleLetters(words).replace(/(?<![\\\p{L}])\p{Ll}/gu, (letter) => `[${letter}${letter.toUpperCase()}]`)

const SAME_LINE = `[^\\S\\n]{1,${MOST_SPACES}}`
const NEXT_LINE = `[^\\S\\n]{0,${MOST_SPACES}}\\n[^\\S\\n]{0,${MOST_SPACES}}(?!(?:${inAnyCase(FIRST_WORDS_OF_CLOSING)})(?!\\p{L}))`

export const NAME_GOES_ON = `(?:(?:${SAME_LINE}|${NEXT_LINE})(?:(?:${inAnyCase(SMALL_WORDS)})${SPACES}){0,2}\\p{Lu}|\\s{0,${MOST_SPACES}}&)`
