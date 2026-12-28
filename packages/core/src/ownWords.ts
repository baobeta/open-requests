import { EMAIL_ADDRESS } from './addresses.ts'
import { ANY_MONTH } from './timeWords.ts'

const OLDER_WORDS_LEFT_OUT = '|'
const LINE_START = '^[^\\S\\n]*'
const FIRST_WORD_BEFORE_OLDER_EMAIL = '(?:on|am|le|el|op|dnia|w\\s+dniu)'
const HAS_WRITTEN =
  '(?<!\\p{L})(?:wrote|writes|schrieb|geschrieben|écrit|escribió|escrito|schreef|geschreven|pisze|napisała?|napisał\\(a\\)|napisana)(?!\\p{L})'

const LINE_WITH_WRITER = new RegExp(
  `^(?:[^\\S\\n]*${FIRST_WORD_BEFORE_OLDER_EMAIL}\\s[^\\n]*(?:\\n(?![^\\S\\n]*\\n)[^\\n]*){0,2}?|[^\\n]*)${HAS_WRITTEN}[^\\n]*:[^\\S\\n]*$`,
  'gimu',
)
const SAME_PERSON_WRITES = /(?<![\p{L}\p{N}])(?:I|[Ii]ch|[Jj]e|[Ii]k|[Ww]e|[Ww]ir|[Nn]ous|[Ww]ij)\s/u
const ADDRESS_IN_LINE = new RegExp(EMAIL_ADDRESS, 'iu')
const DATE_IN_LINE = new RegExp(
  `\\d{1,4}[./-]\\d{1,2}[./-]\\d{1,4}|(?<!\\d)\\d{1,2}(?:\\.|st|nd|rd|th)?\\s+(?:${ANY_MONTH})(?!\\p{L})|(?<!\\p{L})(?:${ANY_MONTH})\\.?\\s+\\d{1,2}(?!\\d)`,
  'iu',
)
const LINE_WITH_COLON_AT_END = /^[^\n]*:[^\S\n]*$/gmu

const MARKED_LINE = /^[^\S\n]*>[^\n]*$/gm
const STARTS_WITH_MARKED_LINE = /^\s*>/

const WORD_FOR_MESSAGE =
  '(?:message|nachricht|mensaje|bericht|wiadomoś|e-?mail|forward|weitergeleitet|transféré|reenviad|doorgestuurd|przekazan|przesłan)'
const WORD_IN_HEAD =
  '(?:from|to|cc|subject|sent|date|von|an|betreff|gesendet|datum|de|à|objet|envoyé|para|asunto|enviado|fecha|van|aan|onderwerp|verzonden|od|do|temat|wysłano|data)'

const STARTS_OF_OLDER_EMAIL = [
  new RegExp(`${LINE_START}[-_=*]{2}[^\\n]*${WORD_FOR_MESSAGE}[^\\n]*[-_=*]{2}[^\\S\\n]*$`, 'imu'),
  /^[^\n]*(?<!\p{L})(?:forwarded|weitergeleitet|transféré|reenviad|doorgestuurd|przekazan|przesłan)[^\n]*:[^\S\n]*$/imu,
  /^(?:[^\S\n]|\*)*(?:from|von|de|van|od)[^\S\n]*:/imu,
  new RegExp(`${LINE_START}\\*?${WORD_IN_HEAD}[^\\S\\n]*:[^\\n]+\\n[^\\S\\n]*\\*?${WORD_IN_HEAD}[^\\S\\n]*:`, 'imu'),
]

const lastLineOf = (text: string): string => text.slice(text.lastIndexOf('\n') + 1)

const isAboutSomebodyElse = (line: string): boolean =>
  ADDRESS_IN_LINE.test(line) || !SAME_PERSON_WRITES.test(lastLineOf(line))

const findLinesBeforeOlderEmail = (text: string): { start: number; end: number }[] => {
  const linesWithWriter = [...text.matchAll(LINE_WITH_WRITER)].filter(([line]) => isAboutSomebodyElse(line))
  const linesWithDateAndAddress = [...text.matchAll(LINE_WITH_COLON_AT_END)].filter(
    ([line]) => ADDRESS_IN_LINE.test(line) && DATE_IN_LINE.test(line),
  )
  return [...linesWithWriter, ...linesWithDateAndAddress].map(({ 0: line, index }) => ({
    start: index,
    end: index + line.length,
  }))
}

const withoutMarkedLines = (body: string): string => {
  const linesAboveMarkedOnes = findLinesBeforeOlderEmail(body)
    .filter(({ end }) => STARTS_WITH_MARKED_LINE.test(body.slice(end)))
    .toSorted((first, second) => second.start - first.start)
  return linesAboveMarkedOnes
    .reduce((text, { start, end }) => text.slice(0, start) + OLDER_WORDS_LEFT_OUT + text.slice(end), body)
    .replace(MARKED_LINE, OLDER_WORDS_LEFT_OUT)
}

const writtenInOneWay = (body: string): string =>
  body
    .replace(/\p{Cf}/gu, '')
    .replace(/\r\n?/g, '\n')
    .normalize('NFC')

export const ownWordsOf = (body: string): string => {
  const text = withoutMarkedLines(writtenInOneWay(body))
  const starts = [
    ...STARTS_OF_OLDER_EMAIL.map((start) => text.search(start)),
    ...findLinesBeforeOlderEmail(text).map(({ start }) => start),
  ]
  return text.slice(0, Math.min(text.length, ...starts.filter((start) => start >= 0)))
}
