import { guessLanguage, LANGUAGES, type Language } from './languages.ts'

export type NumberInWords = { position: number; written: string; value: number }

type Word = { text: string; start: number; end: number }

type Step = { kind: 'value' | 'scale'; amount: number } | { kind: 'connector' }

type Sum = { total: number; current: number; smallestScale: number; isConnected: boolean }

type Phrase = { value: number; end: number }

type NumberLanguage = {
  values: Map<string, number>
  scales: Map<string, number>
  connectors: string[]
  isJoined: boolean
}

type TimeLanguage = { surelyOne: string[]; articles: string[]; before: string[]; units: string[]; plurals: string[] }

export const ALREADY_READ = '|'

const TEN = 10
const TWENTY = 20
const HUNDRED = 100
const THOUSAND = 1000

const wordsOf = (words: string): string[] => words.split(' ').filter((word) => word !== '')

const amountsOf = (table: Record<number, string>): Map<string, number> =>
  new Map(
    Object.entries(table).flatMap(([amount, words]) => wordsOf(words).map((word) => [word, Number(amount)] as const)),
  )

const NUMBERS: Record<Language, NumberLanguage> = {
  english: {
    values: amountsOf({
      1: 'one',
      2: 'two',
      3: 'three',
      4: 'four',
      5: 'five',
      6: 'six',
      7: 'seven',
      8: 'eight',
      9: 'nine',
      10: 'ten',
      11: 'eleven',
      12: 'twelve',
      13: 'thirteen',
      14: 'fourteen',
      15: 'fifteen',
      16: 'sixteen',
      17: 'seventeen',
      18: 'eighteen',
      19: 'nineteen',
      20: 'twenty',
      30: 'thirty',
      40: 'forty',
      50: 'fifty',
      60: 'sixty',
      70: 'seventy',
      80: 'eighty',
      90: 'ninety',
    }),
    scales: amountsOf({
      12: 'dozen',
      100: 'hundred',
      1000: 'thousand',
      1_000_000: 'million',
      1_000_000_000: 'billion',
    }),
    connectors: ['and'],
    isJoined: false,
  },
  german: {
    values: amountsOf({
      1: 'ein eins eine einer einem einen',
      2: 'zwei zwo',
      3: 'drei',
      4: 'vier',
      5: 'fünf fuenf',
      6: 'sechs',
      7: 'sieben',
      8: 'acht',
      9: 'neun',
      10: 'zehn',
      11: 'elf',
      12: 'zwölf zwoelf',
      13: 'dreizehn',
      14: 'vierzehn',
      15: 'fünfzehn fuenfzehn',
      16: 'sechzehn',
      17: 'siebzehn',
      18: 'achtzehn',
      19: 'neunzehn',
      20: 'zwanzig',
      30: 'dreißig dreissig',
      40: 'vierzig',
      50: 'fünfzig fuenfzig',
      60: 'sechzig',
      70: 'siebzig',
      80: 'achtzig',
      90: 'neunzig',
    }),
    scales: amountsOf({
      12: 'dutzend',
      100: 'hundert',
      1000: 'tausend',
      1_000_000: 'million millionen',
      1_000_000_000: 'milliarde milliarden',
    }),
    connectors: ['und'],
    isJoined: true,
  },
  french: {
    values: amountsOf({
      1: 'un une',
      2: 'deux',
      3: 'trois',
      4: 'quatre',
      5: 'cinq',
      6: 'six',
      7: 'sept',
      8: 'huit',
      9: 'neuf',
      10: 'dix',
      11: 'onze',
      12: 'douze',
      13: 'treize',
      14: 'quatorze',
      15: 'quinze',
      16: 'seize',
      20: 'vingt vingts',
      30: 'trente',
      40: 'quarante',
      50: 'cinquante',
      60: 'soixante',
      70: 'septante',
      80: 'huitante octante',
      90: 'nonante',
    }),
    scales: amountsOf({
      8: 'huitaine',
      10: 'dizaine',
      12: 'douzaine',
      15: 'quinzaine',
      20: 'vingtaine',
      30: 'trentaine',
      50: 'cinquantaine',
      100: 'cent cents centaine',
      1000: 'mille',
      1_000_000: 'million millions',
      1_000_000_000: 'milliard milliards',
    }),
    connectors: ['et'],
    isJoined: false,
  },
  spanish: {
    values: amountsOf({
      1: 'un uno una',
      2: 'dos',
      3: 'tres',
      4: 'cuatro',
      5: 'cinco',
      6: 'seis',
      7: 'siete',
      8: 'ocho',
      9: 'nueve',
      10: 'diez',
      11: 'once',
      12: 'doce',
      13: 'trece',
      14: 'catorce',
      15: 'quince',
      16: 'dieciséis dieciseis',
      17: 'diecisiete',
      18: 'dieciocho',
      19: 'diecinueve',
      20: 'veinte',
      21: 'veintiuno veintiuna veintiún veintiun',
      22: 'veintidós veintidos',
      23: 'veintitrés veintitres',
      24: 'veinticuatro',
      25: 'veinticinco',
      26: 'veintiséis veintiseis',
      27: 'veintisiete',
      28: 'veintiocho',
      29: 'veintinueve',
      30: 'treinta',
      40: 'cuarenta',
      50: 'cincuenta',
      60: 'sesenta',
      70: 'setenta',
      80: 'ochenta',
      90: 'noventa',
      100: 'cien ciento',
      200: 'doscientos doscientas',
      300: 'trescientos trescientas',
      400: 'cuatrocientos cuatrocientas',
      500: 'quinientos quinientas',
      600: 'seiscientos seiscientas',
      700: 'setecientos setecientas',
      800: 'ochocientos ochocientas',
      900: 'novecientos novecientas',
    }),
    scales: amountsOf({
      10: 'decena',
      12: 'docena',
      15: 'quincena',
      100: 'centenar',
      1000: 'mil',
      1_000_000: 'millón millon millones',
    }),
    connectors: ['y'],
    isJoined: false,
  },
  dutch: {
    values: amountsOf({
      1: 'een één eén',
      2: 'twee',
      3: 'drie',
      4: 'vier',
      5: 'vijf',
      6: 'zes',
      7: 'zeven',
      8: 'acht',
      9: 'negen',
      10: 'tien',
      11: 'elf',
      12: 'twaalf',
      13: 'dertien',
      14: 'veertien',
      15: 'vijftien',
      16: 'zestien',
      17: 'zeventien',
      18: 'achttien',
      19: 'negentien',
      20: 'twintig',
      30: 'dertig',
      40: 'veertig',
      50: 'vijftig',
      60: 'zestig',
      70: 'zeventig',
      80: 'tachtig',
      90: 'negentig',
    }),
    scales: amountsOf({
      12: 'dozijn',
      100: 'honderd',
      1000: 'duizend',
      1_000_000: 'miljoen',
      1_000_000_000: 'miljard',
    }),
    connectors: ['en', 'ën'],
    isJoined: true,
  },
  polish: {
    values: amountsOf({
      1: 'jeden jedna jedno jednego jednej jednym jedną',
      2: 'dwa dwie dwaj dwóch dwu dwoma dwiema dwóm',
      3: 'trzy trzej trzech trzem trzema',
      4: 'cztery czterej czterech czterem czterema',
      5: 'pięć pięciu',
      6: 'sześć sześciu',
      7: 'siedem siedmiu',
      8: 'osiem ośmiu',
      9: 'dziewięć dziewięciu',
      10: 'dziesięć dziesięciu',
      11: 'jedenaście jedenastu',
      12: 'dwanaście dwunastu',
      13: 'trzynaście trzynastu',
      14: 'czternaście czternastu',
      15: 'piętnaście piętnastu',
      16: 'szesnaście szesnastu',
      17: 'siedemnaście siedemnastu',
      18: 'osiemnaście osiemnastu',
      19: 'dziewiętnaście dziewiętnastu',
      20: 'dwadzieścia dwudziestu',
      30: 'trzydzieści trzydziestu',
      40: 'czterdzieści czterdziestu',
      50: 'pięćdziesiąt pięćdziesięciu',
      60: 'sześćdziesiąt sześćdziesięciu',
      70: 'siedemdziesiąt siedemdziesięciu',
      80: 'osiemdziesiąt osiemdziesięciu',
      90: 'dziewięćdziesiąt dziewięćdziesięciu',
      100: 'sto stu',
      200: 'dwieście dwustu',
      300: 'trzysta trzystu',
      400: 'czterysta czterystu',
      500: 'pięćset pięciuset',
      600: 'sześćset sześciuset',
      700: 'siedemset siedmiuset',
      800: 'osiemset ośmiuset',
      900: 'dziewięćset dziewięciuset',
    }),
    scales: amountsOf({
      12: 'tuzin',
      1000: 'tysiąc tysiące tysięcy tysiąca',
      1_000_000: 'milion miliony milionów miliona',
      1_000_000_000: 'miliard miliardy miliardów miliarda',
    }),
    connectors: [],
    isJoined: false,
  },
}

const SHORT_SCALES = amountsOf({ 1000: 'tsd tys', 1_000_000: 'mio mn mln', 1_000_000_000: 'bn mrd mld' })

const NEVER_FIRST = new Set(['cents', ...SHORT_SCALES.keys()])

const TIME: Record<Language, TimeLanguage> = {
  english: {
    surelyOne: ['one'],
    articles: ['a', 'an'],
    before: wordsOf('in within for after about approximately around takes take needs need another under'),
    units: wordsOf('day week month quarter year hour minute'),
    plurals: wordsOf('days weeks months quarters years hours minutes working business'),
  },
  german: {
    surelyOne: [],
    articles: wordsOf('ein eine einer eines einem einen'),
    before: wordsOf(
      'in innerhalb binnen nach für noch etwa circa ca ungefähr rund dauert mindestens höchstens um seit vor',
    ),
    units: wordsOf(
      'tag tages woche monat monats quartal quartals jahr jahres stunde minute werktag werktages arbeitstag arbeitstages',
    ),
    plurals: wordsOf(
      'tage tagen wochen monate monaten quartale jahre jahren stunden minuten werktage werktagen arbeitstage arbeitstagen',
    ),
  },
  french: {
    surelyOne: [],
    articles: ['un', 'une'],
    before: wordsOf('dans sous en après pendant durant ici d environ prend encore depuis'),
    units: wordsOf('jour semaine mois trimestre an année heure minute'),
    plurals: wordsOf('jours semaines mois trimestres ans années heures minutes'),
  },
  spanish: {
    surelyOne: [],
    articles: ['un', 'una'],
    before: wordsOf('en de tras durante aproximadamente tarda otra otro'),
    units: wordsOf('día dia semana mes trimestre año hora minuto'),
    plurals: wordsOf('días dias semanas meses trimestres años horas minutos'),
  },
  dutch: {
    surelyOne: ['één', 'eén'],
    articles: ['een'],
    before: wordsOf('in binnen over na voor circa ca ongeveer duurt nog van sinds'),
    units: wordsOf('dag week maand kwartaal jaar uur minuut werkdag'),
    plurals: wordsOf('dagen weken maanden kwartalen jaren uren minuten werkdagen'),
  },
  polish: {
    surelyOne: wordsOf('jeden jedna jednego jednej jednym jedną'),
    articles: [],
    before: wordsOf('za ciągu przez po około potrwa'),
    units: wordsOf(
      'dzień dnia tydzień tygodnia miesiąc miesiąca kwartał kwartału rok roku godzina godzinę godziny minutę',
    ),
    plurals: wordsOf('dni tygodnie tygodni miesiące miesięcy kwartały lata lat godziny godzin minuty minut'),
  },
}

const NO_UNIT_ON_THEIR_OWN = new Set(['an', 'working', 'business'])

export const UNITS_OF_TIME = LANGUAGES.flatMap((language) => [
  ...TIME[language].units,
  ...TIME[language].plurals,
]).filter((word) => !NO_UNIT_ON_THEIR_OWN.has(word))

const DAY_UNITS = new Set(wordsOf('day tag tages jour día dia dag dzień dnia'))

const MEASURES: Record<Language, string[]> = {
  english: wordsOf('euros percent metres meters'),
  german: wordsOf('euro prozent meter'),
  french: wordsOf('euros pour mètres mille'),
  spanish: wordsOf('euros por metros mil'),
  dutch: wordsOf('procent meter'),
  polish: wordsOf('euro procent metrów złotych'),
}

const HOME_OF_LOOKALIKE = new Map<string, Language>([
  ['ten', 'english'],
  ['once', 'spanish'],
  ['dos', 'spanish'],
  ['onze', 'french'],
  ['seize', 'french'],
  ['sept', 'french'],
  ['cent', 'french'],
])
const NEEDS_UNIT = new Set(['neuf'])

const WORDS_OF_THANKS = new Set(
  wordsOf('thanks gracias merci mercis dank danke dankjewel excuses disculpas perdones fois veces mal maal dzięki'),
)
const WORDS_BEFORE_PERCENT = new Set(['per', 'pour', 'por'])
const WORDS_FOR_PERCENT = new Set(['cent', 'cien', 'ciento'])
const DIGITS_BEFORE = /\|\s?$/
const LONGEST_DIGITS_BEFORE = `${ALREADY_READ} `.length

const longestFirst = (words: string[]): string[] => words.toSorted((first, second) => second.length - first.length)

const PARTS_OF_JOINED_WORDS = new Map(
  LANGUAGES.filter((language) => NUMBERS[language].isJoined).map((language) => {
    const { values, scales, connectors } = NUMBERS[language]
    return [language, longestFirst([...values.keys(), ...scales.keys(), ...connectors])] as const
  }),
)

const readStep = (language: Language, word: string): Step | null => {
  const { values, scales, connectors } = NUMBERS[language]
  const value = values.get(word)
  if (value !== undefined) return { kind: 'value', amount: value }
  const scale = scales.get(word) ?? SHORT_SCALES.get(word)
  if (scale !== undefined) return { kind: 'scale', amount: scale }
  return connectors.includes(word) ? { kind: 'connector' } : null
}

const readJoinedWord = (language: Language, word: string): Step[] => {
  const parts = PARTS_OF_JOINED_WORDS.get(language) ?? []
  const steps: Step[] = []
  let position = 0
  while (position < word.length) {
    const start = position
    const part = parts.find((candidate) => word.startsWith(candidate, start))
    const step = part === undefined ? null : readStep(language, part)
    if (part === undefined || step === null) return []
    steps.push(step)
    position += part.length
  }
  return steps
}

const readSteps = (language: Language, word: string): Step[] => {
  const step = readStep(language, word)
  if (step === null) return readJoinedWord(language, word)
  return step.kind === 'connector' && NUMBERS[language].isJoined ? [] : [step]
}

const isRoundTen = (amount: number): boolean => amount >= TWENTY && amount < HUNDRED && amount % TEN === 0

const QUATRE = 4
const SEPT = 7
const SOIXANTE = 60
const QUATRE_VINGTS = 80

const canFollowInFrench = (rest: number, amount: number): boolean => {
  const isSeventyOrNinety = (rest === SOIXANTE || rest === QUATRE_VINGTS) && amount >= TEN && amount < TWENTY
  const isSeventeenToNineteen = rest === TEN && amount >= SEPT && amount < TEN
  return isSeventyOrNinety || isSeventeenToNineteen
}

const canFollow = (language: Language, rest: number, amount: number, isConnected: boolean): boolean => {
  if (rest === 0) return amount < HUNDRED
  if (NUMBERS[language].isJoined) return rest < TEN && isRoundTen(amount) && isConnected
  if (language === 'french' && canFollowInFrench(rest, amount)) return true
  return isRoundTen(rest) && amount < TEN && !(language === 'english' && isConnected)
}

const addValue = (language: Language, sum: Sum, amount: number): Sum | null => {
  const { current, isConnected } = sum
  const rest = current % HUNDRED
  if (language === 'french' && rest === QUATRE && amount === TWENTY)
    return { ...sum, current: current - rest + rest * amount, isConnected: false }
  return current === 0 || canFollow(language, rest, amount, isConnected)
    ? { ...sum, current: current + amount, isConnected: false }
    : null
}

const addScale = (sum: Sum, scale: number): Sum | null => {
  const { total, current, smallestScale } = sum
  if (scale < THOUSAND)
    return current < HUNDRED ? { ...sum, current: Math.max(current, 1) * scale, isConnected: false } : null
  if (scale > smallestScale)
    return { total: (total + current) * scale, current: 0, smallestScale: scale, isConnected: false }
  if (scale === smallestScale || (current === 0 && total > 0)) return null
  return { total: total + Math.max(current, 1) * scale, current: 0, smallestScale: scale, isConnected: false }
}

const addStep = (language: Language, sum: Sum, step: Step): Sum | null => {
  if (step.kind === 'connector')
    return sum.total + sum.current > 0 && !sum.isConnected ? { ...sum, isConnected: true } : null
  return step.kind === 'value' ? addValue(language, sum, step.amount) : addScale(sum, step.amount)
}

const addSteps = (language: Language, start: Sum, steps: Step[]): Sum | null =>
  steps.reduce<Sum | null>((sum, step) => (sum === null ? null : addStep(language, sum, step)), start)

const NOTHING: Sum = { total: 0, current: 0, smallestScale: Number.POSITIVE_INFINITY, isConnected: false }

const isNextTo = (text: string, first: Word | undefined, second: Word | undefined): boolean =>
  first !== undefined && second !== undefined && /^(?:\s+|-)$/.test(text.slice(first.end, second.start))

const readPhrase = (text: string, words: Word[], start: number, language: Language): Phrase | null => {
  const firstWord = words[start]
  if (firstWord === undefined || NEVER_FIRST.has(firstWord.text)) return null
  let phrase: Phrase | null = null
  let sum: Sum | null = NOTHING
  for (let index = start; index === start || isNextTo(text, words[index - 1], words[index]); index += 1) {
    const steps = readSteps(language, words[index]?.text ?? '')
    sum = steps.length === 0 ? null : addSteps(language, sum, steps)
    if (sum === null) return phrase
    if (!sum.isConnected) phrase = { value: sum.total + sum.current, end: index }
  }
  return phrase
}

const isUnit = (language: Language, word: string | undefined): boolean =>
  word !== undefined &&
  (TIME[language].units.includes(word) || TIME[language].plurals.includes(word) || MEASURES[language].includes(word))

const isIdiom = (words: Word[], start: number, { end }: Phrase): boolean => {
  const [wordBefore = '', word = '', wordAfter = ''] = [words[start - 1], words[start], words[end + 1]].map(
    (found) => found?.text,
  )
  const isPercent = WORDS_BEFORE_PERCENT.has(wordBefore) && WORDS_FOR_PERCENT.has(word)
  const isThanksAMillion = wordBefore === 'a' && words[start - 2]?.text === 'thanks'
  return isPercent || isThanksAMillion || WORDS_OF_THANKS.has(wordAfter)
}

const isLookalike = (
  text: string,
  { text: word, start }: Word,
  language: Language,
  textLanguage: Language,
): boolean => {
  if (NEEDS_UNIT.has(word)) return true
  const isCoin = word === 'cent' && DIGITS_BEFORE.test(text.slice(Math.max(0, start - LONGEST_DIGITS_BEFORE), start))
  const home = HOME_OF_LOOKALIKE.get(word)
  return isCoin || (home !== undefined && (home !== language || home !== textLanguage))
}

const readBestPhrase = (text: string, words: Word[], start: number, textLanguage: Language): Phrase | null => {
  const word = words[start]
  if (word === undefined) return null
  const languages = [textLanguage, ...LANGUAGES.filter((language) => language !== textLanguage)]
  return languages.reduce<Phrase | null>((best, language) => {
    const phrase = readPhrase(text, words, start, language)
    if (phrase === null || phrase.value === 1 || (best !== null && best.end >= phrase.end)) return best
    const isCertain = phrase.end > start || isUnit(language, words[phrase.end + 1]?.text)
    const isNoNumber = isIdiom(words, start, phrase) || (!isCertain && isLookalike(text, word, language, textLanguage))
    return isNoNumber ? best : phrase
  }, null)
}

const isOneUnitOfTime = (text: string, words: Word[], start: number, language: Language): boolean => {
  const { surelyOne, articles, before, units } = TIME[language]
  const word = words[start]
  const unit = words[start + 1]
  if (word === undefined || unit === undefined || !isNextTo(text, word, unit) || !units.includes(unit.text))
    return false
  const isAfterTimeWord = before.includes(words[start - 1]?.text ?? '')
  return (
    (surelyOne.includes(word.text) && (isAfterTimeWord || !DAY_UNITS.has(unit.text))) ||
    (articles.includes(word.text) && isAfterTimeWord)
  )
}

const isPolishUnitWithoutNumber = (text: string, words: Word[], start: number): boolean => {
  const word = words[start]
  const { before, units } = TIME.polish
  return (
    word !== undefined &&
    units.includes(word.text) &&
    !DAY_UNITS.has(word.text) &&
    isNextTo(text, words[start - 1], word) &&
    before.includes(words[start - 1]?.text ?? '')
  )
}

const readOneUnitOfTime = (text: string, words: Word[], start: number): Phrase | null => {
  if (isPolishUnitWithoutNumber(text, words, start)) return { value: 1, end: start }
  return LANGUAGES.some((language) => isOneUnitOfTime(text, words, start, language))
    ? { value: 1, end: start + 1 }
    : null
}

const splitIntoWords = (text: string): Word[] =>
  [...text.matchAll(/\p{L}+/gu)].map(({ 0: word, index }) => ({
    text: word.toLowerCase(),
    start: index,
    end: index + word.length,
  }))

export const readNumbersInWords = (text: string): NumberInWords[] => {
  const words = splitIntoWords(text)
  const textLanguage = guessLanguage(text)
  const found: NumberInWords[] = []
  let index = 0
  while (index < words.length) {
    const phrase = readBestPhrase(text, words, index, textLanguage) ?? readOneUnitOfTime(text, words, index)
    const [first, last] = [words[index], words[phrase?.end ?? index]]
    if (phrase !== null && first !== undefined && last !== undefined)
      found.push({ position: first.start, written: text.slice(first.start, last.end), value: phrase.value })
    index = (phrase?.end ?? index) + 1
  }
  return found
}

const SCALES_AFTER_DIGITS = new Map(
  [...SHORT_SCALES, ...LANGUAGES.flatMap((language) => [...NUMBERS[language].scales])].filter(
    ([word, scale]) => scale >= HUNDRED && !word.startsWith('cent'),
  ),
)

export const ANY_SCALE_AFTER_DIGITS = longestFirst([...SCALES_AFTER_DIGITS.keys()]).join('|')

export const scaleOfWord = (word: string): number => SCALES_AFTER_DIGITS.get(word.toLowerCase()) ?? Number.NaN
