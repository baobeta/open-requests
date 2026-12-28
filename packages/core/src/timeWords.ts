import type { Language } from './languages.ts'

type NamedPeriod = { name: string; pattern: string }

const wordsOf = (words: string): string[] => words.split(' ').filter((word) => word !== '')
const partsOf = (parts: string): string[] => parts.split(',').map((part) => part.trim())
const longestFirst = (words: string[]): string[] => words.toSorted((first, second) => second.length - first.length)
const anyOf = (words: string[]): string => longestFirst(words).join('|')

const MONTHS = [
  { english: 'January', names: 'january januar jänner januari janvier enero styczeń stycznia styczniu', short: 'jan' },
  {
    english: 'February',
    names: 'february februar februari février fevrier febrero luty lutego lutym',
    short: 'feb févr',
  },
  { english: 'March', names: 'march märz maerz maart mars marzo marzec marca marcu', short: 'mar mrz' },
  { english: 'April', names: 'april avril abril kwiecień kwietnia kwietniu', short: 'apr avr abr' },
  { english: 'May', names: 'may mai mei mayo maj maja maju', short: '' },
  { english: 'June', names: 'june juni juin junio czerwiec czerwca czerwcu', short: 'jun' },
  { english: 'July', names: 'july juli juillet julio lipiec lipca lipcu', short: 'jul juil' },
  { english: 'August', names: 'august augustus août aout agosto sierpień sierpnia sierpniu', short: 'aug' },
  { english: 'September', names: 'september septembre septiembre wrzesień września wrześniu', short: 'sep sept' },
  {
    english: 'October',
    names: 'october oktober octobre octubre październik października październiku',
    short: 'oct okt',
  },
  { english: 'November', names: 'november novembre noviembre listopad listopada listopadzie', short: 'nov' },
  {
    english: 'December',
    names: 'december dezember décembre decembre diciembre grudzień grudnia grudniu',
    short: 'dec dez déc dic',
  },
].map(({ english, names, short }) => ({ english, names: wordsOf(names), short: wordsOf(short) }))

export const ANY_MONTH = anyOf(MONTHS.flatMap(({ names, short }) => [...names, ...short]))
export const SHORT_MONTHS = MONTHS.flatMap(({ short }) => short)
export const ANY_FULL_MONTH = anyOf(MONTHS.flatMap(({ names }) => names))

export const monthNumber = (name: string): number =>
  MONTHS.findIndex(({ names, short }) => [...names, ...short].includes(name.toLowerCase())) + 1

export const englishMonth = (month: number): string => MONTHS[month - 1]?.english ?? ''

const POLISH_MONTHS_THAT_LOOK_LIKE_OTHER_WORDS = new Set(['maj', 'maja', 'marca'])
const SURE_WORD_BEFORE_MONTH = /(?<!\p{L})(?:in|by|until|till|since|during|early|mid|late)[\s-]+$/iu
const WORD_BEFORE_CAPITAL_MONTH =
  /(?<!\p{L})(?:of|from|to|and|or|before|after|next|last|this|for|between|through|end|both)[\s-]+$/iu
const WORDS_AFTER_MONTH = /^\s+(?:is|was|will|would|works|suits|at|or|and)(?!\p{L})/iu

const isMonthMay = (name: string, before: string, after: string): boolean =>
  SURE_WORD_BEFORE_MONTH.test(before) ||
  (name !== 'may' && (WORD_BEFORE_CAPITAL_MONTH.test(before) || WORDS_AFTER_MONTH.test(after)))

export const isMonthName = (name: string, before: string, after: string, language: Language): boolean => {
  const lowerCaseName = name.toLowerCase()
  if (lowerCaseName === 'may') return isMonthMay(name, before, after)
  if (name === 'march') return SURE_WORD_BEFORE_MONTH.test(before)
  const looksLikeOtherWord = POLISH_MONTHS_THAT_LOOK_LIKE_OTHER_WORDS.has(lowerCaseName)
  return !looksLikeOtherWord || (language === 'polish' && name === lowerCaseName)
}

const WEEKDAYS = [
  { english: 'Sunday', names: 'sunday sonntag dimanche domingo zondag niedziela niedzielę niedzieli niedziele' },
  { english: 'Monday', names: 'monday montag lundi lunes maandag poniedziałek poniedziałku poniedziałki' },
  { english: 'Tuesday', names: 'tuesday dienstag mardi martes dinsdag wtorek wtorku wtorki' },
  { english: 'Wednesday', names: 'wednesday mittwoch mercredi miércoles miercoles woensdag środa środę środy środzie' },
  { english: 'Thursday', names: 'thursday donnerstag jeudi jueves donderdag czwartek czwartku czwartki' },
  { english: 'Friday', names: 'friday freitag vendredi viernes vrijdag piątek piątku piątki' },
  {
    english: 'Saturday',
    names: 'saturday samstag sonnabend samedi sábado sabado zaterdag sobota sobotę soboty sobocie',
  },
].map(({ english, names }) => ({ english, names: wordsOf(names) }))

const ANY_WEEKDAY = anyOf(WEEKDAYS.flatMap(({ names }) => names))
const PART_OF_DAY = 'früh|morgen|vormittag|mittag|nachmittag|abend|ochtend|middag|avond'

export const WEEKDAY = `(${ANY_WEEKDAY})(?:s|en|es|e)?(?:(?:${PART_OF_DAY})s?)?`

export const weekdayNumber = (name: string): number =>
  WEEKDAYS.findIndex(({ names }) => names.includes(name.toLowerCase()))

export const englishWeekday = (weekday: number): string => WEEKDAYS[weekday]?.english ?? ''

export const weekdayOfDate = (year: number, month: number, day: number): number =>
  new Date(Date.UTC(year, month - 1, day)).getUTCDay()

const ENGLISH_ORDINALS = partsOf(
  'first, second, third, fourth, fifth, sixth, seventh, eighth, ninth, tenth, eleventh, twelfth, thirteenth, fourteenth, fifteenth, sixteenth, seventeenth, eighteenth, nineteenth, twentieth, twenty first, twenty second, twenty third, twenty fourth, twenty fifth, twenty sixth, twenty seventh, twenty eighth, twenty ninth, thirtieth, thirty first',
)
const GERMAN_ORDINALS = partsOf(
  'erste, zweite, dritte, vierte, fünfte, sechste, siebte, achte, neunte, zehnte, elfte, zwölfte, dreizehnte, vierzehnte, fünfzehnte, sechzehnte, siebzehnte, achtzehnte, neunzehnte, zwanzigste, einundzwanzigste, zweiundzwanzigste, dreiundzwanzigste, vierundzwanzigste, fünfundzwanzigste, sechsundzwanzigste, siebenundzwanzigste, achtundzwanzigste, neunundzwanzigste, dreißigste, einunddreißigste',
)
const DUTCH_ORDINALS = partsOf(
  'eerste, tweede, derde, vierde, vijfde, zesde, zevende, achtste, negende, tiende, elfde, twaalfde, dertiende, veertiende, vijftiende, zestiende, zeventiende, achttiende, negentiende, twintigste, eenentwintigste, tweeëntwintigste, drieëntwintigste, vierentwintigste, vijfentwintigste, zesentwintigste, zevenentwintigste, achtentwintigste, negenentwintigste, dertigste, eenendertigste',
)
const DUTCH_DAYS = partsOf(
  'één, twee, drie, vier, vijf, zes, zeven, acht, negen, tien, elf, twaalf, dertien, veertien, vijftien, zestien, zeventien, achttien, negentien, twintig, eenentwintig, tweeëntwintig, drieëntwintig, vierentwintig, vijfentwintig, zesentwintig, zevenentwintig, achtentwintig, negenentwintig, dertig, eenendertig',
)
const FRENCH_DAYS = partsOf(
  'premier, deux, trois, quatre, cinq, six, sept, huit, neuf, dix, onze, douze, treize, quatorze, quinze, seize, dix sept, dix huit, dix neuf, vingt, vingt et un, vingt deux, vingt trois, vingt quatre, vingt cinq, vingt six, vingt sept, vingt huit, vingt neuf, trente, trente et un',
)
const SPANISH_DAYS = partsOf(
  'uno, dos, tres, cuatro, cinco, seis, siete, ocho, nueve, diez, once, doce, trece, catorce, quince, dieciséis, diecisiete, dieciocho, diecinueve, veinte, veintiuno, veintidós, veintitrés, veinticuatro, veinticinco, veintiséis, veintisiete, veintiocho, veintinueve, treinta, treinta y uno',
)
const POLISH_ORDINALS = partsOf(
  'pierwszego, drugiego, trzeciego, czwartego, piątego, szóstego, siódmego, ósmego, dziewiątego, dziesiątego, jedenastego, dwunastego, trzynastego, czternastego, piętnastego, szesnastego, siedemnastego, osiemnastego, dziewiętnastego, dwudziestego, dwudziestego pierwszego, dwudziestego drugiego, dwudziestego trzeciego, dwudziestego czwartego, dwudziestego piątego, dwudziestego szóstego, dwudziestego siódmego, dwudziestego ósmego, dwudziestego dziewiątego, trzydziestego, trzydziestego pierwszego',
)

const DAYS_BY_WORDS = new Map<string, number>([
  ['primero', 1],
  ...[
    ENGLISH_ORDINALS,
    GERMAN_ORDINALS,
    GERMAN_ORDINALS.map((ordinal) => `${ordinal}n`),
    GERMAN_ORDINALS.map((ordinal) => `${ordinal}r`),
    DUTCH_ORDINALS,
    DUTCH_DAYS,
    FRENCH_DAYS,
    SPANISH_DAYS,
    POLISH_ORDINALS,
  ].flatMap((days) => days.map((words, index) => [words, index + 1] as const)),
])

export const ANY_DAY_IN_WORDS = longestFirst([...DAYS_BY_WORDS.keys()])
  .join('|')
  .replaceAll(' ', '[\\s-]+')

export const dayOfWords = (words: string): number =>
  DAYS_BY_WORDS.get(words.toLowerCase().replace(/[\s-]+/g, ' ')) ?? Number.NaN

export const ANY_DAY_WITHOUT_MONTH = longestFirst([
  ...ENGLISH_ORDINALS,
  ...GERMAN_ORDINALS.map((ordinal) => `${ordinal}n`),
  ...DUTCH_ORDINALS,
  ...POLISH_ORDINALS,
])
  .join('|')
  .replaceAll(' ', '[\\s-]+')

const WORDS_BEFORE_DAY =
  /(?<!\p{L})(?:(?:on|by|until|till|before|after|since|from)\s+the|am|bis\s+zum|vom|(?:op|tot|voor|vanaf|sinds)\s+de|do|od|dnia|le|el)\s+$/iu
const GERMAN_WORDS_BEFORE_DAY = /(?<!\p{L})(?:am|bis\s+zum|vom)\s+$/iu
const END_OF_CLAUSE = /^\s*(?:$|[.,;:!?)])/u
const GERMAN_WORD_THAT_IS_NO_NOUN = /^\s+(?!(?:und|oder)\s)\p{Ll}/u

export const isDayWithoutMonth = (before: string, after: string): boolean =>
  (WORDS_BEFORE_DAY.test(before) && END_OF_CLAUSE.test(after)) ||
  (GERMAN_WORDS_BEFORE_DAY.test(before) && GERMAN_WORD_THAT_IS_NO_NOUN.test(after))

const SPANISH_END = 'fin(?:al(?:es)?)?\\s+de\\s+'

const UNITS = [
  { name: 'week', words: 'week woche semaine semana tydzień tygodniu tygodnia', wordsForEnd: [] },
  {
    name: 'month',
    words: 'month monat monats mois mes maand miesiąc miesiącu miesiąca',
    wordsForEnd: ['month-end', 'monatsendes?', `${SPANISH_END}mes`],
  },
  {
    name: 'quarter',
    words: 'quarter quartal quartals trimestre kwartaal kwartał kwartale kwartału',
    wordsForEnd: ['quarter-end', 'quartalsendes?', `${SPANISH_END}trimestre`],
  },
  {
    name: 'year',
    words: 'year jahr jahres an année annee año jaar rok roku',
    wordsForEnd: ['year-end', 'jahresendes?', `${SPANISH_END}año`],
  },
]

const QUARTERS_OF_YEAR = [
  {
    name: 'first',
    number: 1,
    words: 'first erste ersten erster erstes premier primer eerste pierwszy pierwszym pierwszego',
  },
  {
    name: 'second',
    number: 2,
    words: 'second zweite zweiten zweiter zweites deuxième segundo tweede drugi drugim drugiego',
  },
  {
    name: 'third',
    number: 3,
    words: 'third dritte dritten dritter drittes troisième tercer derde trzeci trzecim trzeciego',
  },
  {
    name: 'fourth',
    number: 4,
    words: 'fourth vierte vierten vierter viertes quatrième cuarto vierde czwarty czwartym czwartego',
  },
]

const NEXT_BEFORE_UNIT =
  'next|following|coming|upcoming|n(?:ä|ae)chste[nrsm]?|kommende[nrsm]?|folgende[nrsm]?|volgende?|komende?|aanstaande|pr[oó]xim[oa]|prochaine?|przyszły|przyszłym|przyszłego|następny|następnym|następnego'
const NEXT_AFTER_UNIT = 'prochaine?|suivante?|pr[oó]xim[oa]|siguiente|que\\s+viene'
const THIS_BEFORE_UNIT = 'this|diese[nrsm]?|cette|ce|esta|este|deze|dit|tym|tego'
const END_BEFORE_UNIT =
  "end[\\s-]+of[\\s-]+(?:the[\\s-]+)?|ende\\s+(?:der|des)\\s+|fin\\s+(?:de\\s+la|du|de\\s+l['’]|del)\\s*|final(?:es)?\\s+(?:de\\s+la|del)\\s+|einde?\\s+van\\s+(?:de|het)\\s+|(?:koniec|końca|końcem|końcu)\\s+"

const MORNING_BEFORE = 'guten|gute|gutem|schönen|am|heute|gestern|jeden|diesen|den|vom|goede|goeie|deze|de|elke'
const MORNING_BEFORE_IN_SPANISH = 'la|esta|una|cada|buena|media'

const periodsOfUnit = ({ name, words, wordsForEnd }: (typeof UNITS)[number]): NamedPeriod[] => {
  const unit = `(?:${anyOf(wordsOf(words))})`
  return [
    { name: `next ${name}`, pattern: `(?:${NEXT_BEFORE_UNIT})\\s+${unit}|${unit}\\s+(?:${NEXT_AFTER_UNIT})` },
    { name: `this ${name}`, pattern: `(?:${THIS_BEFORE_UNIT})\\s+${unit}` },
    { name: `the end of the ${name}`, pattern: [`(?:${END_BEFORE_UNIT})${unit}`, ...wordsForEnd].join('|') },
  ]
}

const QUARTER = anyOf(UNITS.filter(({ name }) => name === 'quarter').flatMap(({ words }) => wordsOf(words)))

const periodOfQuarter = ({ name, number, words }: (typeof QUARTERS_OF_YEAR)[number]): NamedPeriod => ({
  name: `the ${name} quarter`,
  pattern: `(?:${anyOf(wordsOf(words))}|(?<!\\d)${number}(?:\\.o?|st|nd|rd|th|er|e|ème|o))\\s+(?:${QUARTER})|(?<!\\d)Q${number}(?!\\d)`,
})

export const PERIODS: NamedPeriod[] = [
  ...UNITS.flatMap(periodsOfUnit),
  ...QUARTERS_OF_YEAR.map(periodOfQuarter),
  { name: 'today', pattern: "today|heute(?!\\s+morgen)|aujourd['’]hui|hoy|vandaag|dziś|dzisiaj" },
  {
    name: 'the day after tomorrow',
    pattern: 'day\\s+after\\s+tomorrow|(?:ü|ue)bermorgen|après[\\s-]demain|pasado\\s+mañana|overmorgen|pojutrze',
  },
  {
    name: 'tomorrow',
    pattern: `tomorrow|morgen(?:ochtend|middag|namiddag|avond)|demain|jutro|jutra|(?<!(?<!\\p{L})(?:${MORNING_BEFORE_IN_SPANISH})\\s)mañana|(?<!(?:(?<!\\p{L})(?:${MORNING_BEFORE})|\\|)\\s)morgen`,
  },
]

export const isMorningGreeting = (written: string, after: string): boolean =>
  written === 'Morgen' && !/^\s+(?!zusammen)\p{Ll}/u.test(after)
