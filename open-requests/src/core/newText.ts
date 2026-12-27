import { ignoringSpacesAndCapitals } from './questions.ts'

const QUOTE_MARKS = /^\s*(?:>\s*)+/

const comparableLine = (line: string): string => ignoringSpacesAndCapitals(line.replace(QUOTE_MARKS, ''))

export const textWrittenAfter = (olderTexts: string[], body: string): string => {
  const olderLines = new Set(olderTexts.flatMap((text) => text.split('\n').map(comparableLine)))
  const allOlderText = olderTexts.map((text) => text.split('\n').map(comparableLine).join(' ')).join('\n')
  const isOldLine = (line: string): boolean =>
    olderLines.has(comparableLine(line)) || (QUOTE_MARKS.test(line) && allOlderText.includes(comparableLine(line)))
  return body
    .split('\n')
    .filter((line) => !isOldLine(line))
    .join('\n')
}
