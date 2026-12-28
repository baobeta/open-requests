import { LANGUAGES, type Language } from './languages.ts'
import { placesOf, wholeWords, wordList } from './phrases.ts'

const ANY_ENDING = '\\p{L}*'

const NAMES_OF_LANGUAGES: Record<Language, RegExp> = {
  english: wholeWords(
    wordList(`
      english englisch${ANY_ENDING} anglais(?:es?)? anglophones? ingl[eé]s(?:a|as|es)? engels(?:e|talig${ANY_ENDING})?
      angielsk${ANY_ENDING}
    `),
  ),
  german: wholeWords(
    wordList(`
      german deutsch(?!land)${ANY_ENDING} allemande?s? germanophones? alem[aá]n(?:a|as|es)? duits(?:e|talig${ANY_ENDING})?
      niemieck${ANY_ENDING}
    `),
  ),
  french: wholeWords(
    wordList(`
      french französisch${ANY_ENDING} fran[cç]ais(?:es?)? francophones? franc[eé]s(?:a|as|es)? frans(?:e|talig${ANY_ENDING})?
      francusk${ANY_ENDING}
    `),
  ),
  spanish: wholeWords(
    wordList(`
      spanish spanisch${ANY_ENDING} espagnole?s? hispanophones? espa[nñ]ol(?:a|as|es)? castellano spaans(?:e|talig${ANY_ENDING})?
      hiszpa[nń]sk${ANY_ENDING}
    `),
  ),
  dutch: wholeWords(
    wordList(`
      dutch flemish niederländisch${ANY_ENDING} holländisch${ANY_ENDING} n[eé]erlandais(?:es?)? n[eé]erlandophones?
      hollandais(?:es?)? neerland[eé]s(?:a|as|es)? holand[eé]s(?:a|as|es)? nederlands(?:e|talig${ANY_ENDING})? vlaams
      niderlandzk${ANY_ENDING} holendersk${ANY_ENDING}
    `),
  ),
  polish: wholeWords(
    wordList(`
      polish polnisch${ANY_ENDING} polonais(?:es?)? polac[oa]s? pools(?:e|talig${ANY_ENDING})? polsk(?:i|im|iego|iemu|ą|u)
    `),
  ),
}

export const findNamedLanguages = (text: string): Language[] =>
  LANGUAGES.filter((language) => placesOf(text, NAMES_OF_LANGUAGES[language]).length > 0)
