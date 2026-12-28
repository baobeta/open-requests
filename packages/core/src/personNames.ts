import { EMAIL_ADDRESS, isSameAddress } from './addresses.ts'
import type { Person } from './mail.ts'
import {
  inAnyCase,
  isSmallWordOfName,
  NAME_GOES_ON,
  NOT_INSIDE_WORD_AFTER,
  NOT_INSIDE_WORD_BEFORE,
  patternOfNameWord,
  SPACES,
  withSimpleLetters,
} from './nameWords.ts'
import { overlaps, placesOf, wordList, type Place } from './phrases.ts'
import { ANY_MONTH } from './timeWords.ts'

export const TITLES = wordList(`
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
const WORDS_BEFORE_A_WITHOUT_ACCENT =
  '(?:[eE]nviar|[eE]nvi\\p{L}+|[mM]and\\p{L}+|[rR]espond\\p{L}+|[cC]ontest\\p{L}+|[eE]scrib\\p{L}+|[dD]irectamente|[cC]opia|respuesta|informacion|[rR]epondre|[eE]nvoyer|[eE]crire|[tT]ransmettre|reponse)\\s+a'

const WORDS_BEFORE_A_TIME = wordList(`
  by on in until till before after from since
  am im ab bis vor nach seit
  le en avant après dès
  el hasta desde antes
  op tot voor vanaf na
  w we od po przed
`)

const TITLE = new RegExp(`^(?:${TITLES})\\.?$`, 'iu')
const INITIAL = /^\p{Lu}\.?$/u
const TWO_CAPITALS = /\p{Lu}.*\p{Lu}/u
const TEXT_IN_BRACKETS = /\([^)]*\)|\[[^\]]*\]/gu
const TEXT_AFTER_BAR = /\|.*$/su

const NAME_WORD = "\\p{Lu}[\\p{L}\\p{M}'’-]*"
const PERSON_BEFORE_ADDRESS = new RegExp(
  `(?<![\\p{L}\\p{N}'’-])(?!(?:${inAnyCase(WORDS_BEFORE_A_TIME)})\\s)(${NAME_WORD}(?:[ \\t]+\\p{Ll}{2,3}){0,2}[ \\t]+${NAME_WORD})[ \\t]*[,;:(<\\[–-]?[ \\t]*(?:mailto:)?(${EMAIL_ADDRESS})`,
  'gu',
)

const BETWEEN_NAME_WORDS = `${SPACES}(?:\\p{Lu}\\.?${SPACES})?`
const AFTER_TITLE = `(?<=${NOT_INSIDE_WORD_BEFORE}(?:${inAnyCase(TITLES)})\\.?${SPACES})`
const AFTER_WORD_BEFORE_RECEIVER = `(?<=${NOT_INSIDE_WORD_BEFORE}(?:${inAnyCase(WORDS_BEFORE_A_RECEIVER)}|${WORDS_BEFORE_A_WITHOUT_ACCENT})${SPACES})`
const NO_MONTH = `(?!(?:${inAnyCase(ANY_MONTH)})${NOT_INSIDE_WORD_AFTER})`
const WORD_THAT_IS_NO_FIRST_NAME = `(?:${inAnyCase(TITLES)}|${inAnyCase(WORDS_BEFORE_A_RECEIVER)})${NOT_INSIDE_WORD_AFTER}`

export type PersonWithAddress = { person: Person; place: Place }

type NameParts = { wholeNames: string[]; firstNames: string[]; lastNames: string[]; shortNames: string[] }

const personalPartOf = (name: string): string =>
  name.replace(TEXT_IN_BRACKETS, ' ').replace(TEXT_AFTER_BAR, ' ').replace(/\s+/g, ' ').trim()

const inUsualOrder = (name: string): string => {
  const [lastName = '', firstName = '', ...others] = name.split(',')
  return firstName.trim() === '' || others.length > 0 ? name : `${firstName} ${lastName}`
}

const withCapitals = (name: string): string =>
  /\p{Lu}/u.test(name) ? name : name.replace(/(?<!\p{L})\p{Ll}/gu, (letter) => letter.toUpperCase())

const wordsOfName = (name: string): string[] =>
  name.includes('@')
    ? []
    : withCapitals(inUsualOrder(name))
        .split(/\s+/)
        .filter((word) => /\p{L}/u.test(word))

const isInCapitals = (word: string): boolean => TWO_CAPITALS.test(word) && word === word.toUpperCase()

const withLastNameAtEnd = (words: string[]): string[] => {
  const firstOther = words.findIndex((word) => !isInCapitals(word))
  const others = words.slice(firstOther)
  return firstOther <= 0 || others.some(isInCapitals) ? words : [...others, ...words.slice(0, firstOther)]
}

const isPartOfNextWord = (word: string, position: number): boolean =>
  /^\p{Ll}/u.test(word) || (position > 0 && isSmallWordOfName(word))

const joinSmallWords = (words: string[]): string[][] =>
  words.reduce<string[][]>((parts, word, position) => {
    const previous = words[position - 1]
    const belongsToPrevious = previous !== undefined && isPartOfNextWord(previous, position - 1)
    return belongsToPrevious ? [...parts.slice(0, -1), [...(parts.at(-1) ?? []), word]] : [...parts, [word]]
  }, [])

const patternOfWords = (words: string[]): string => words.map(patternOfNameWord).join(BETWEEN_NAME_WORDS)

const patternOfNames = (names: string[]): string => `(?:${names.join('|')})${NOT_INSIDE_WORD_AFTER}`

const partsOfName = (name: string): NameParts => {
  const allWords = wordsOfName(personalPartOf(name.normalize('NFC')))
  const fullWords = allWords.filter((word) => !TITLE.test(word) && !INITIAL.test(word))
  const words = withLastNameAtEnd(fullWords)
  const parts = joinSmallWords(words)
  const lastParts = parts.slice(1)
  const isOnlyLastName = parts.length === 1 && allWords.some((word) => TITLE.test(word))
  return {
    wholeNames: words.length > 1 ? [words, fullWords].map(patternOfWords) : [],
    firstNames: isOnlyLastName
      ? []
      : parts.map((_, position) => patternOfWords(parts.slice(0, Math.max(1, parts.length - 1 - position)).flat())),
    lastNames: [lastParts.flat(), ...lastParts, words.slice(-1)].filter(({ length }) => length > 0).map(patternOfWords),
    shortNames: lastParts.map((lastName) => patternOfWords([...(parts[0] ?? []), ...lastName])),
  }
}

const hasOtherPerson = (words: string, { firstNames, lastNames }: NameParts): { first: boolean; last: boolean } => {
  const ownNames = [...firstNames, ...lastNames]
  if (ownNames.length === 0) return { first: false, last: false }
  const own = patternOfNames(ownNames)
  const first = firstNames.at(-1)
  const last = lastNames.length > 0 ? patternOfNames(lastNames) : null
  const otherLastName = `${NOT_INSIDE_WORD_BEFORE}${first}${NOT_INSIDE_WORD_AFTER}(?!${BETWEEN_NAME_WORDS}${own})${NAME_GOES_ON}`
  const otherFirstName = `${NOT_INSIDE_WORD_BEFORE}(?!${WORD_THAT_IS_NO_FIRST_NAME}|${own})\\p{Lu}\\p{L}+${SPACES}${last}`
  return {
    first: first !== undefined && new RegExp(otherLastName, 'u').test(words),
    last: last !== null && new RegExp(otherFirstName, 'u').test(words),
  }
}

const BETWEEN_TEXTS = '\n\n'
const NO_NAME_GOES_ON = `(?!${NAME_GOES_ON})`

const findPlacesWithPatterns = (words: string, patterns: string[]): Place[] =>
  patterns.flatMap((pattern) => placesOf(words, new RegExp(pattern, 'gu')))

const patternsOfWholeName = ({ wholeNames, shortNames }: NameParts): string[] => [
  ...wholeNames.map((name) => `${NOT_INSIDE_WORD_BEFORE}${name}${NOT_INSIDE_WORD_AFTER}`),
  ...shortNames.map((name) => `${NOT_INSIDE_WORD_BEFORE}${name}${NOT_INSIDE_WORD_AFTER}${NO_NAME_GOES_ON}`),
]

const findPlacesOfName = (words: string, parts: NameParts): Place[] => {
  const { firstNames, lastNames } = parts
  const namesAfterTitle = [...firstNames, ...lastNames]
  return findPlacesWithPatterns(words, [
    ...patternsOfWholeName(parts),
    ...(namesAfterTitle.length > 0 ? [`${AFTER_TITLE}${patternOfNames(namesAfterTitle)}${NO_NAME_GOES_ON}`] : []),
    ...(firstNames.length > 0
      ? [`${AFTER_WORD_BEFORE_RECEIVER}${NO_MONTH}${patternOfNames(firstNames)}${NO_NAME_GOES_ON}`]
      : []),
  ])
}

const withoutNamesOfOthers = (parts: NameParts, everythingWritten: string): NameParts => {
  const other = hasOtherPerson(everythingWritten, parts)
  return { ...parts, firstNames: other.first ? [] : parts.firstNames, lastNames: other.last ? [] : parts.lastNames }
}

export const findPlacesOfPerson = (
  written: string,
  person: Person,
  knownPeople: Person[],
  otherTexts: string[] = [],
): Place[] => {
  const words = withSimpleLetters(written)
  const everythingWritten = [words, ...otherTexts.map(withSimpleLetters)].join(BETWEEN_TEXTS)
  const placesOfOthers = knownPeople
    .filter(({ address }) => !isSameAddress(address, person.address))
    .flatMap(({ name }) => findPlacesOfName(words, partsOfName(name)))
  return findPlacesOfName(words, withoutNamesOfOthers(partsOfName(person.name), everythingWritten)).filter(
    (place) => !placesOfOthers.some((other) => overlaps(place, other)),
  )
}

export const findMentionsOf = (words: string, { name }: Person): Place[] => {
  const parts = partsOfName(name)
  const { firstNames, lastNames } = parts
  return findPlacesWithPatterns(withSimpleLetters(words), [
    ...patternsOfWholeName(parts),
    ...(firstNames.length > 0 ? [`${NOT_INSIDE_WORD_BEFORE}${patternOfNames(firstNames)}${NO_NAME_GOES_ON}`] : []),
    ...(lastNames.length > 0 ? [`${AFTER_TITLE}${patternOfNames(lastNames)}${NO_NAME_GOES_ON}`] : []),
  ])
}

export const isNamedIn = (words: string, person: Person, knownPeople: Person[]): boolean =>
  findPlacesOfPerson(words, person, knownPeople).length > 0

export const findPeopleWithAddress = (text: string): PersonWithAddress[] =>
  [...text.matchAll(PERSON_BEFORE_ADDRESS)].map(({ 0: written, 1: name = '', 2: address = '', index }) => ({
    person: { name, address },
    place: { start: index, end: index + written.length },
  }))
