export type Place = { start: number; end: number }

const LONGEST_WORD_BETWEEN = 40

export const wordList = (words: string): string => words.trim().split(/\s+/).join('|')

export const wholeWords = (pattern: string): RegExp => new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, 'giu')

export const placesOf = (text: string, pattern: RegExp): Place[] =>
  [...text.matchAll(pattern)].map(({ 0: found, index }) => ({ start: index, end: index + found.length }))

export const overlaps = (first: Place, second: Place): boolean => first.start < second.end && second.start < first.end

export const wordsBetween = (most: number, stopWords: string): string =>
  `(?:(?!(?:${stopWords})(?!\\p{L}))[\\p{L}\\p{N}-]{1,${LONGEST_WORD_BETWEEN}}(?:\\s+|')){0,${most}}`

export const WORDS_THAT_END_A_PHRASE = wordList(`
  we i it they you he she is are was were will can could has have had do does not and or but if at in on for after with from who which about
  wir ich es ist sind war wird werden kann können hat haben nicht und oder aber bei mit nach aus für über im am an
  nous je il est sont et ou mais dans pour avec après sur
  son está están y o pero con sobre tras
  wij zijn wordt heeft hebben niet en of maar met na
  jest są i lub ale z na po
`)

export const eachOnce = (texts: string[]): string[] =>
  texts.filter((text, index) => texts.findIndex((other) => other.toLowerCase() === text.toLowerCase()) === index)
