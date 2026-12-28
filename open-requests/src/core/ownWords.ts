const OLDER_WORDS_LEFT_OUT = '|'
const LINE_START = '^[^\\S\\n]*'
const FIRST_WORD_BEFORE_OLDER_EMAIL = '(?:on|am|le|el|op|dnia|w\\s+dniu)'
const HAS_WRITTEN = '(?<!\\p{L})(?:wrote|schrieb|écrit|escribió|schreef|napisała?|napisał\\(a\\))(?!\\p{L})'

const LINE_BEFORE_OLDER_EMAIL = new RegExp(
  `${LINE_START}(?:${FIRST_WORD_BEFORE_OLDER_EMAIL}\\s[^\\n]*(?:\\n(?![^\\S\\n]*\\n)[^\\n]*){0,2}?|[^\\n]*)${HAS_WRITTEN}[^\\n]*:[^\\S\\n]*$`,
  'gimu',
)
const MARKED_LINE = /^[^\S\n]*>[^\n]*$/gm
const STARTS_WITH_MARKED_LINE = /^\s*>/

const STARTS_OF_OLDER_EMAIL = [
  /^[^\S\n]*[-_=*]{2,}[^\S\n]*\p{L}[^\n]*[-_=*]{2,}[^\S\n]*$/mu,
  /^[^\n]*(?<!\p{L})(?:forwarded|weitergeleitet|transféré|reenviad|doorgestuurd|przekazan|przesłan)[^\n]*:[^\S\n]*$/imu,
  /^[\s*]*(?:from|von|de|van|od)[^\S\n]*:/imu,
]

const withoutMarkedLines = (body: string): string =>
  body
    .replace(LINE_BEFORE_OLDER_EMAIL, (line, position: number) =>
      STARTS_WITH_MARKED_LINE.test(body.slice(position + line.length)) ? OLDER_WORDS_LEFT_OUT : line,
    )
    .replace(MARKED_LINE, OLDER_WORDS_LEFT_OUT)

export const ownWordsOf = (body: string): string => {
  const text = withoutMarkedLines(body)
  const starts = [...STARTS_OF_OLDER_EMAIL.map((start) => text.search(start)), text.search(LINE_BEFORE_OLDER_EMAIL)]
  return text.slice(0, Math.min(text.length, ...starts.filter((start) => start >= 0)))
}
