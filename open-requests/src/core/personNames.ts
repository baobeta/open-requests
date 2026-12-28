import { EMAIL_ADDRESS, isSameAddress } from './addresses.ts'
import type { Person } from './mail.ts'
import { placesOf, wordList, type Place } from './phrases.ts'
import { ANY_MONTH } from './timeWords.ts'

const TITLES = wordList(`
  mr mrs ms miss mx dr prof professor
  herr herrn frau
  m mme mlle monsieur madame mademoiselle maître
  señor señora señorita sr sra srta don doña
  heer dhr mevrouw mevr mw meneer
  pan pana panu pani panią
`)

const WORDS_BEFORE_A_RECEIVER = wordList(`
  to ask answer tell inform contact email mail write call send give copy
  colleague clerk assistant secretary deputy partner
  an kollege kollegen kollegin mitarbeiter mitarbeiterin assistent assistentin assistenten sekretärin vertreter vertreterin
  à contacter collègue assistante associé associée adjoint adjointe secrétaire
  compañero compañera colega asistente ayudante socio socia secretaria secretario
  aan naar collega assistente medewerker medewerkster
  do
`)
const SPANISH_TO = '(?:enviar|envi\\p{L}+|mand\\p{L}+|respond\\p{L}+|contest\\p{L}+|escrib\\p{L}+|directamente|copia)\\s+a'

const SMALL_WORD = /^\p{Ll}/u
const TITLE = new RegExp(`^(?:${TITLES})\\.?$`, 'iu')
const NOT_INSIDE_WORD_BEFORE = '(?<![\\p{L}\\p{N}-])'
const NOT_INSIDE_WORD_AFTER = '(?![\\p{L}\\p{N}-])'
const NO_NAME_GOES_ON = '(?![ \\t]+\\p{Lu})'

const NAME_WORD = "\\p{Lu}[\\p{L}\\p{M}'’-]*"
const PERSON_BEFORE_ADDRESS = new RegExp(
  `(?<![\\p{L}\\p{N}'’-])(${NAME_WORD}(?:[ \\t]+\\p{Ll}{2,3}){0,2}[ \\t]+${NAME_WORD})[ \\t]*[,;:(<\\[–-]?[ \\t]*(?:mailto:)?(${EMAIL_ADDRESS})`,
  'gu',
)

const withoutAccents = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '')

const inUsualOrder = (name: string): string => {
  const [lastName = '', firstName = '', ...others] = name.split(',')
  return firstName.trim() === '' || others.length > 0 ? name : `${firstName} ${lastName}`
}

const nameWordsOf = (name: string): string[] =>
  name.includes('@')
    ? []
    : withoutAccents(inUsualOrder(name))
        .split(/\s+/)
        .filter((word) => /\p{L}/u.test(word) && !TITLE.test(word))

const patternOfWord = (word: string): string => {
  const exactWord = word.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')
  return SMALL_WORD.test(word) ? `[${word.charAt(0)}${word.charAt(0).toUpperCase()}]${exactWord.slice(1)}` : exactWord
}

const patternOfWords = (words: string[]): string => words.map(patternOfWord).join('\\s+')

const ignoringCapitals = (words: string): string =>
  withoutAccents(words).replace(/(?<![\\\p{L}])\p{Ll}/gu, (letter) => `[${letter}${letter.toUpperCase()}]`)

const AFTER_TITLE = `(?<=${NOT_INSIDE_WORD_BEFORE}(?:${ignoringCapitals(TITLES)})\\.?\\s+)`
const AFTER_WORD_BEFORE_RECEIVER = `(?<=${NOT_INSIDE_WORD_BEFORE}(?:${ignoringCapitals(WORDS_BEFORE_A_RECEIVER)}|${SPANISH_TO})\\s+)`
const NO_MONTH = `(?!(?:${ignoringCapitals(ANY_MONTH)})${NOT_INSIDE_WORD_AFTER})`

const patternsOfName = (name: string): RegExp[] => {
  const words = nameWordsOf(name)
  const partsOfName = [words.slice(0, 1), words.slice(1), words.slice(-1)].filter(({ length }) => length > 0)
  const anyPart = partsOfName.map(patternOfWords).join('|')
  const wholeName = words.length > 1 ? [`${NOT_INSIDE_WORD_BEFORE}${patternOfWords(words)}${NOT_INSIDE_WORD_AFTER}`] : []
  const partAlone =
    partsOfName.length === 0
      ? []
      : [
          `(?:${AFTER_TITLE}|${AFTER_WORD_BEFORE_RECEIVER}${NO_MONTH})(?:${anyPart})${NOT_INSIDE_WORD_AFTER}${NO_NAME_GOES_ON}`,
        ]
  return [...wholeName, ...partAlone].map((pattern) => new RegExp(pattern, 'gu'))
}

const findPlacesOfName = (words: string, { name }: Person): Place[] =>
  patternsOfName(name).flatMap((pattern) => placesOf(withoutAccents(words), pattern))

const overlaps = (first: Place, second: Place): boolean => first.start < second.end && second.start < first.end

export const isNamedIn = (words: string, person: Person, knownPeople: Person[]): boolean => {
  const placesOfOthers = knownPeople
    .filter(({ address }) => !isSameAddress(address, person.address))
    .flatMap((other) => findPlacesOfName(words, other))
  return findPlacesOfName(words, person).some((place) => !placesOfOthers.some((other) => overlaps(place, other)))
}

export const findPeopleWithAddress = (text: string): Person[] =>
  [...text.matchAll(PERSON_BEFORE_ADDRESS)].map(([, name = '', address = '']) => ({ name, address }))
