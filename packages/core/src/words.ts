const CHARACTER_WITHOUT_SPACES = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}]'
const WORD = new RegExp(`${CHARACTER_WITHOUT_SPACES}|(?:(?!${CHARACTER_WITHOUT_SPACES})[\\p{L}\\p{N}])+`, 'gu')

export const wordsIn = (text: string): string[] => text.normalize('NFC').toLowerCase().match(WORD) ?? []

export const containsWords = (text: string, words: string): boolean =>
  ` ${wordsIn(text).join(' ')} `.includes(` ${wordsIn(words).join(' ')} `)

export const withoutHiddenCharacters = (text: string): string => text.replace(/\p{Cf}/gu, '').normalize('NFKC')
