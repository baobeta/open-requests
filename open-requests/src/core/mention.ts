import { withoutHiddenCharacters } from './words.ts'

const CENTS_OF_ZERO = /[.,]0{1,2}(?!\d)/g
const NUMBER_IN_GROUPS = /(?<![\d.,])[1-9]\d{0,2}(?:([.,'’ ])\d{3})(?:\1\d{3})*(?![.,]?\d)/g
const GROUP_MARKS = /[.,'’ ]/g
const THOUSANDS = /(\d) ?(?:k|thousand|tausend|tsd|mille|mil|tys|duizend)(?!\p{L})/gu
const NUMBER_OR_WORD = /\d+(?:[.,]\d+)*|\p{L}+/gu

const withoutAccents = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '')

const comparableWords = (text: string): string => {
  const words = withoutAccents(withoutHiddenCharacters(text))
    .toLowerCase()
    .replaceAll('€', ' euro ')
    .replace(CENTS_OF_ZERO, '')
    .replace(NUMBER_IN_GROUPS, (number) => number.replace(GROUP_MARKS, ''))
    .replace(THOUSANDS, '$1000')
    .match(NUMBER_OR_WORD)
  return ` ${(words ?? []).join(' ')} `
}

export const isMentionedIn = (text: string, spellings: string[]): boolean => {
  const words = comparableWords(text)
  return spellings.some((spelling) => words.includes(comparableWords(spelling)))
}
