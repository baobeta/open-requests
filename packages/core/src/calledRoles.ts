import { withoutAddresses } from './addresses.ts'
import { guessLanguage, LANGUAGES, type Language } from './languages.ts'
import { eachOnce, wholeWords, wordList, wordsBetween, WORDS_THAT_END_A_PHRASE } from './phrases.ts'
import { withPlainQuotationMarks } from './quotes.ts'

type RoleWords = { our: string; ofOurs: string; the: string; clients: string; colleagues: string }

const MOST_WORDS_BETWEEN = 6
const MOST_WORDS_AFTER_AND = 3
const AND = 'and|und|et|y|e|en|i|oraz'

const ROLE_WORDS: Record<Language, RoleWords> = {
  english: {
    our: 'our|my',
    ofOurs: 'of\\s+(?:ours|mine)',
    the: 'the',
    clients: 'clients?|customers?',
    colleagues: 'colleagues?|co-?workers?',
  },
  german: {
    our: '(?:unser|mein)(?:e[mnrs]?)?',
    ofOurs: 'von\\s+(?:uns|mir)',
    the: 'der|die|das|den|dem|des|vom|zum|beim|zur',
    clients:
      '(?!(?:er|be)kunden)\\p{L}{0,30}(?<!se|ur)(?:kunden?|kundin(?:nen)?)|(?:klient|mandant)(?:en|in|innen)?|auftraggeber(?:s|n|in|innen)?',
    colleagues: '\\p{L}{0,30}kolleg(?:en?|in|innen|[:*_]innen)',
  },
  french: {
    our: 'notre|nos|mon|ma|mes',
    ofOurs: 'à\\s+(?:nous|moi)',
    the: 'le|la|les|au|aux|du',
    clients: 'cliente?s?',
    colleagues: 'collègues?',
  },
  spanish: {
    our: 'nuestr[oa]s?|mis?',
    ofOurs: 'nuestr[oa]s?|mí[oa]s?',
    the: 'el|la|los|las|al|del',
    clients: 'client[ea]s?',
    colleagues: 'compañer[oa]s?|colegas?',
  },
  dutch: {
    our: 'onze|ons|mijn',
    ofOurs: 'van\\s+(?:ons|mij)',
    the: 'de',
    clients: '\\p{L}{0,30}(?:klant(?:en)?|cliënte?n?)|opdrachtgevers?',
    colleagues: "\\p{L}{0,30}collega(?:'?s)?",
  },
  polish: {
    our: 'nasz(?:a|ą|e|ego|emu|ej|ych|ym|ymi)?|nasi|mój|moj(?:a|ą|e|ego|emu|ej)|moi(?:ch|m|mi)?',
    ofOurs: 'nasz(?:a|ego|ej)?',
    the: '',
    clients: 'klien(?:t(?:a|owi|em|ów|om|ami|ka|ki|ce|kę|ką)?|ci)',
    colleagues:
      'kole(?:ga|gi|dze|gę|gą|dzy|gów|gom|gami)|koleżan(?:ka|ki|ce|kę|ką|ek)|współpracowni(?:k|ka|kowi|kiem|cy|ków|ca|cę|cą)',
  },
}

const WORDS_BEFORE_SOMEBODY_ELSE = wordList(`
  ${WORDS_THAT_END_A_PHRASE.replaceAll('|', ' ')}
  the a an your their his her its this that of to by another other others every some any asked
  der die das den dem des ein eine einen einem einer eines ihr ihre ihren ihrem ihrer ihres von zu zur zum
  le la les un une des du votre vos leur leurs son sa ses au aux
  el los las una su sus tu tus del al
  de het een uw jullie hun van te aan
  pana pani państwa do od dla
`)

const describingWords = wordsBetween(MOST_WORDS_BETWEEN, WORDS_BEFORE_SOMEBODY_ELSE)
const lastDescribingWords = wordsBetween(MOST_WORDS_AFTER_AND, `${WORDS_BEFORE_SOMEBODY_ELSE}|s`)

const phraseOf = (owners: string, words: string): string =>
  `(?:${owners})\\s+${describingWords}(?:(?:${AND})\\s+(?!(?:${words})(?!\\p{L}))${lastDescribingWords})?(?:${words})`

const everyLanguage = (patternOf: (words: RoleWords) => string): RegExp =>
  wholeWords(LANGUAGES.map((language) => patternOf(ROLE_WORDS[language])).join('|'))

const OUR_CLIENT = everyLanguage(
  ({ our, ofOurs, the, clients }) =>
    `${phraseOf(our, clients)}|(?:${clients})\\s+(?:${ofOurs})${the === '' ? '' : `|(?:${the})\\s+(?:${clients})`}`,
)
const OUR_COLLEAGUE = everyLanguage(
  ({ our, ofOurs, colleagues }) => `${phraseOf(our, colleagues)}|(?:${colleagues})\\s+(?:${ofOurs})`,
)
const THE_CLIENT_IN_POLISH =
  /(?<!\p{L})(?<!(?:pana|pani|państwa|wasz\p{L}{0,3}|twój|twoj\p{L}{1,3})\s+)klient(?:a|owi|em|ka|ki|ce|kę|ką)?(?!\p{L})/giu

const readable = (message: string): string => withoutAddresses(withPlainQuotationMarks(message))

export const findCalledClients = (message: string): string[] => {
  const text = readable(message)
  const found = text.match(OUR_CLIENT) ?? []
  const isPolish = guessLanguage(text) === 'polish'
  return eachOnce(isPolish && found.length === 0 ? (text.match(THE_CLIENT_IN_POLISH) ?? []) : found)
}

export const findCalledColleagues = (message: string): string[] =>
  eachOnce(readable(message).match(OUR_COLLEAGUE) ?? [])
