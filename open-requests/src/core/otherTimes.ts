import { UNITS_OF_TIME } from './numberWords.ts'
import { wholeWords, wordList } from './phrases.ts'
import { SHORT_MONTHS } from './timeWords.ts'

const SHORT_MONTHS_THAT_LOOK_LIKE_OTHER_WORDS = ['mar', 'sep', 'sept']

export const UNIT_OF_TIME = `(?:${UNITS_OF_TIME.toSorted((first, second) => second.length - first.length).join('|')}|wks?|hrs?)(?!\\p{L})`
export const WORDS_BEFORE_UNIT = '(?:(?:working|business|calendar|more|full|weitere[nr]?|autres|andere)\\s+)?'

const LENGTH_WITHOUT_NUMBER = wholeWords(
  `(?:${wordList(`
    few several some coming next within half
    paar einige einigen wenige wenigen nächste nächsten kommende kommenden halbe halben
    quelques prochains prochaines demi
    unos unas pocos pocas algunos algunas próximos próximas medio media
    enkele aantal komende volgende
    kilka kilku najbliższe najbliższych pół
  `)}|couple\\s+of|half\\s+an?|par\\s+de)[\\s-]{1,3}${WORDS_BEFORE_UNIT}(?:${UNIT_OF_TIME}|(?:dniach|tygodniach|miesiącach)(?!\\p{L}))`,
)

const PART_OF_PERIOD = wholeWords(
  [
    '(?:within|(?:later|earlier)\\s+in|in\\s+the\\s+course\\s+of|end\\s+of|middle\\s+of)\\s+the\\s+(?:day|week|month|year)|in\\s+(?:days|weeks|months|hours)|eod|eow|cob|end\\s+of\\s+(?:day|week|month)',
    'im\\s+laufe\\s+(?:der|des)\\s+(?:woche|tages|monats|jahres)|(?:mitte|anfang)\\s+(?:der|des)\\s+(?:woche|monats|jahres)|in\\s+(?:tagen|wochen)',
    "(?:dans|en\\s+cours\\s+de|au\\s+cours\\s+de)\\s+(?:la|le|l')\\s*(?:journée|semaine|mois|année)|en\\s+milieu\\s+de\\s+semaine",
    '(?:durante|a\\s+lo\\s+largo\\s+de|en\\s+el\\s+transcurso\\s+de)\\s+(?:la\\s+semana|el\\s+(?:día|mes))|a\\s+mediados\\s+de\\s+(?:semana|mes)',
    'in\\s+de\\s+loop\\s+van\\s+de\\s+(?:dag|week|maand)|halverwege\\s+de\\s+(?:week|maand)',
    'w\\s+ciągu\\s+(?:dnia|tygodnia|miesiąca)|w\\s+połowie\\s+(?:tygodnia|miesiąca)',
  ].join('|'),
)

const SHORT_MONTH = wholeWords(
  `(?:in|by|until|till|since|before|after|early|mid|late|end\\s+of|im|bis|ab|seit|anfang|mitte|ende|en|fin|début|avant|hasta|desde|eind|begin|tot|vanaf|w|do|od)[\\s-]+(?:${[
    ...SHORT_MONTHS.filter((month) => !SHORT_MONTHS_THAT_LOOK_LIKE_OTHER_WORDS.includes(month)),
    'sept?(?=\\s*(?:$|[.,;:!?)]))',
  ].join('|')})`,
)

const DAY = '(?:0?[1-9]|[12]\\d|3[01])'
const MONTH = '(?:0?[1-9]|1[0-2])'
const inBothOrders = (mark: string): string => `(?:${DAY}${mark}${MONTH}|${MONTH}${mark}${DAY})`
const YEAR = '(?:(?:19|20)\\d{2}|\\d{2})'
const NOT_IN_LONGER_NUMBER = '(?<![\\d./-])'
const NUMBER_ENDS = '(?!\\d|[./-]\\d)'

const DATE_IN_FIGURES = new RegExp(
  `${NOT_IN_LONGER_NUMBER}(?:${inBothOrders('/')}/${YEAR}|${inBothOrders('-')}-${YEAR})${NUMBER_ENDS}`,
  'gu',
)
const DAY_AND_MONTH_IN_FIGURES = new RegExp(
  `(?<=(?<!\\p{L})(?:on|by|until|till|before|after|since|from|am|bis|vom|zum|ab|le|du|au|avant|dès|el|del|al|hasta|op|uiterlijk|tot|vóór|voor|vanaf|dnia|do|od|przed)(?:\\s{1,3}the)?\\s{1,3})${inBothOrders('/')}${NUMBER_ENDS}(?!\\s+(?:of|der|des|de|du|del|van)(?!\\p{L}))`,
  'giu',
)
const WEEK_IN_FIGURES =
  /(?<!(?:per|a|each|every|pro|je|jede|par|por|cada)\s{1,3})(?<!\p{L})(?:(?:weeks?|kw|cw|wk|kalenderwoche|woche|semaine|semana|tydzień|tygodniu|tygodnia)\s*(?:no\.?|nr\.?|n°|number)?\s?\d{1,2}(?![\d\p{L}]|[.,]\d)|\d{1,2}\.\s?(?:kw|kalenderwoche|woche)(?!\p{L}))/giu

export const OTHER_TIMES = [
  LENGTH_WITHOUT_NUMBER,
  PART_OF_PERIOD,
  SHORT_MONTH,
  DATE_IN_FIGURES,
  DAY_AND_MONTH_IN_FIGURES,
  WEEK_IN_FIGURES,
]
