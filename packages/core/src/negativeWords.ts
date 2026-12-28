import type { MarkedText } from './highlight.ts'
import { TITLES } from './personNames.ts'
import { wordList } from './phrases.ts'

const WORDS_BEFORE_NAME = wordList('to with an mit à a au avec con aan naar met do z also auch aussi también ook')

const anyOf = (patterns: string[]): string => patterns.join('|')
const asPhrases = (phrases: string): string =>
  phrases
    .trim()
    .split(/\s*\n\s*/)
    .join('|')
    .replaceAll(' ', '\\s+')
    .replaceAll("'", "['’]")

const NOT =
  "(?:(?:not|never|cannot|nicht|kein\\p{L}{0,2}|nie|niemals|ne|jamais|no|nunca|jamás|tampoco|niet|geen|nooit|nigdy)(?!\\p{L})|\\p{L}+n['’]t(?!\\p{L})|n['’](?=\\p{L}))"
const IN_PLACE_OF = asPhrases(`
  instead of
  rather than
  except
  statt
  anstatt
  anstelle
  außer
  pas (?:à|a|au)
  au lieu
  plutôt que
  sauf
  en (?:lugar|vez) de
  excepto
  in plaats van
  behalve
  zamiast
  oprócz
`)

const NOT_LATER_OR_NOT_ONLY =
  '(?:not|no|nicht|niet|nie)\\s+(?:later|only|just|später|nur|allein|solo|sólo|alleen|tylko)'
const FRIENDLY_REQUESTS = asPhrases(`
  not hesitate
  n'hésitez pas à
  zögern sie nicht
  no duden?
  aarzel niet
  nie wahaj się
  not forget
  nicht vergessen
  n'oubliez pas
  no olviden?
  vergeet niet
  nie zapomnij
`)
const WORDS_ABOUT_THE_PAST = asPhrases(`
  (?:have|has|had|did|was|were) not
  (?:have|has|had|did|was|were)n't
  (?:i|we) never
  noch nicht
  noch kein\\p{L}{0,2}
  n'(?:a|ai|as|avez|avons|ont) (?:pas|jamais)
  (?:aún|todavía) no
  no (?:he|ha|has|han|hemos)
  nog (?:niet|geen)
  jeszcze nie
`)
const WORDS_ABOUT_THE_WRITER = asPhrases(`
  (?:i|we) (?:am|are|will) (?:not|no longer)
  i'm (?:not|no longer)
  (?:ich bin|wir sind) nicht
  je ne suis
  nous ne sommes
  (?:ya )?no (?:estoy|soy|estamos|somos)
  (?:ik ben|wij zijn) niet
  nie jestem
`)
const HARMLESS_WORDS = new RegExp(
  `(?<!\\p{L})(?:${anyOf([NOT_LATER_OR_NOT_ONLY, FRIENDLY_REQUESTS, WORDS_ABOUT_THE_PAST, WORDS_ABOUT_THE_WRITER])})(?!\\p{L})`,
  'giu',
)

const NO_LONGER_OR_NOT_ALLOWED = asPhrases(`
  no longer
  (?:must|should|shall) not
  (?:must|should|shall)n't
  do(?:es)?(?: not|n't) (?:need|want|use|send)
  nicht mehr
  (?:soll|sollte|darf|braucht)[^\\n]{0,40} nicht
  nicht (?:senden|schicken|schreiben|anschreiben|weiterleiten|weitergeben|fragen)
  (?:ne |n')\\p{L}+ plus
  ne doit
  ya no
  no debe
  niet meer
  (?:mag|moet|hoeft)[^\\n]{0,40} niet
  niet (?:sturen|mailen|schrijven|doorsturen|vragen)
  już nie
  nie (?:powinien|powinna|jest już)
`)
const AGAINST_NEXT_WORDS = new RegExp(`(?<!\\p{L})(?:${NOT}|(?:${IN_PLACE_OF})(?!\\p{L}))`, 'iu')
const AGAINST_EARLIER_WORDS = new RegExp(`(?<!\\p{L})(?:${NO_LONGER_OR_NOT_ALLOWED})(?!\\p{L})`, 'iu')

const PUNCTUATION_BETWEEN = '[,;!?()]|[^\\S\\n][–—-]\\s'
const WORDS_THAT_START_A_CLAUSE = wordList(`
  but so because since as if when while until who which therefore
  sondern aber weil da denn wenn falls daher deshalb
  mais car parce si donc puisque quand qui
  sino pero porque así cuando
  maar want omdat als dus
  ale lecz bo ponieważ jeśli więc
`)
const WORDS_THAT_ASK = wordList('please bitte merci veuillez graag alstublieft proszę')
const PLEASE_IN_SPANISH = 'por\\s+favor'
const WORDS_THAT_JOIN = wordList('and or nor und oder et ou ni y o en of i lub ani')

const NAME_FOLLOWS_LATER = `(?!\\s+(?:(?:${WORDS_BEFORE_NAME}|${TITLES})\\.?\\s+)*$)`
const START_OF_CLAUSE = new RegExp(
  `${PUNCTUATION_BETWEEN}|:(?!\\s*\\n)${NAME_FOLLOWS_LATER}|(?<!\\p{L})(?:${WORDS_THAT_START_A_CLAUSE}|${WORDS_THAT_ASK}|${PLEASE_IN_SPANISH}|(?!en\\s+(?:lugar|vez)\\s)(?:${WORDS_THAT_JOIN})(?!\\p{L})${NAME_FOLLOWS_LATER})(?!\\p{L})`,
  'giu',
)
const END_OF_CLAUSE = new RegExp(
  `${PUNCTUATION_BETWEEN}|:|(?<!\\p{L})(?:${WORDS_THAT_START_A_CLAUSE}|${WORDS_THAT_JOIN})(?!\\p{L})`,
  'iu',
)

const startOfLastClause = (text: string): number =>
  [...text.matchAll(START_OF_CLAUSE)].reduce((_, { 0: found, index }) => index + found.length, 0)

const textBeforeNextClause = (text: string): string => text.slice(0, END_OF_CLAUSE.exec(text)?.index ?? text.length)

export const isNegativeAround = ({ before, after }: MarkedText): boolean => {
  const wordsBefore = before.replace(HARMLESS_WORDS, ' ')
  const wordsAfter = after.replace(HARMLESS_WORDS, ' ')
  return (
    AGAINST_NEXT_WORDS.test(wordsBefore.slice(startOfLastClause(wordsBefore))) ||
    AGAINST_EARLIER_WORDS.test(textBeforeNextClause(wordsAfter))
  )
}
