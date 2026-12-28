type ReplyHeader = { start: RegExp; verb: RegExp; proof: RegExp }

const LINE_END = /\r\n?|\n/
const QUOTED_LINE = /^\s*>/
const DIVIDING_LINE = /^_*$/
const MOST_LINES_OF_A_HEADER = 3
const LINES_TO_LOOK_AHEAD = 6

const DIGIT = /\d/
const TIME_OR_ADDRESS = /\d:\d\d|@/

const REPLY_HEADERS: ReplyHeader[] = [
  { start: /^On\b/, verb: /\bwrote:$/, proof: DIGIT },
  { start: /^Am\b/, verb: /\bschrieb\b/, proof: TIME_OR_ADDRESS },
  { start: /^Op\b/, verb: /\bschreef\b/, proof: TIME_OR_ADDRESS },
  { start: /^Le\b/, verb: /\ba écrit ?:$/, proof: DIGIT },
  { start: /^El\b/, verb: /\bescribió:$/, proof: DIGIT },
]

const OUTLOOK_LINE =
  /^-{2,}\s?(?:Original Message|Ursprüngliche Nachricht|Oorspronkelijk bericht|Message d'origine|Mensaje original)\s?-{2,}$/i
const OUTLOOK_SENDER = /^\*{0,2}(?:From|Von|Van|De)\s?:/
const OUTLOOK_DAY = /^\*{0,2}(?:Sent|Gesendet|Verzonden|Envoyé|Enviado)\s?:/

const isReplyHeader = ([firstLine = '', ...otherLines]: string[]): boolean => {
  const text = [firstLine, ...otherLines].join(' ')
  return (
    text.endsWith(':') &&
    REPLY_HEADERS.some(
      ({ start, verb, proof }) =>
        start.test(firstLine) && !otherLines.some((line) => start.test(line)) && verb.test(text) && proof.test(text),
    )
  )
}

const startsWithReplyHeader = (lines: string[]): boolean => {
  const emptyLine = lines.indexOf('')
  const paragraph = emptyLine < 0 ? lines : lines.slice(0, emptyLine)
  return paragraph
    .slice(0, MOST_LINES_OF_A_HEADER)
    .some((_line, index, header) => isReplyHeader(header.slice(0, index + 1)))
}

const startsWithOutlookHeader = (lines: string[]): boolean => {
  const [firstLine = '', ...otherLines] = lines.filter((line) => line !== '').slice(0, MOST_LINES_OF_A_HEADER)
  return (
    OUTLOOK_LINE.test(firstLine) ||
    (OUTLOOK_SENDER.test(firstLine) && otherLines.some((line) => OUTLOOK_DAY.test(line)))
  )
}

const startsQuotedEmail = (lines: string[], position: number): boolean => {
  if (lines[position] === '') return false
  const nextLines = lines.slice(position, position + LINES_TO_LOOK_AHEAD)
  return startsWithReplyHeader(nextLines) || startsWithOutlookHeader(nextLines)
}

export const withoutQuotedEmails = (text: string): string => {
  const lines = text.split(LINE_END)
  const trimmedLines = lines.map((line) => line.trim())
  const quoteStart = trimmedLines.findIndex((_line, position) => startsQuotedEmail(trimmedLines, position))
  const ownLines = quoteStart < 0 ? lines : lines.slice(0, quoteStart)
  const lastWrittenLine = trimmedLines.slice(0, ownLines.length).findLastIndex((line) => !DIVIDING_LINE.test(line))
  return ownLines
    .slice(0, lastWrittenLine + 1)
    .filter((line) => !QUOTED_LINE.test(line))
    .join('\n')
    .trim()
}
