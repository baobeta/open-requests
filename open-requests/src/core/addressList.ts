import type { Person } from './mail.ts'

const SEPARATORS = [',', ';']
const ADDRESS = /^[^\s@]+@[^\s@]+$/
const SPACES_AND_COLONS = /[\s:]+/
const ESCAPED_CHARACTER = /\\(.)/g

const splitIntoEntries = (header: string): string[] => {
  const entries: string[] = []
  let start = 0
  let isQuoted = false
  let isEscaped = false
  let isInBrackets = false
  for (let position = 0; position < header.length; position += 1) {
    const character = header.charAt(position)
    if (isEscaped) isEscaped = false
    else if (isQuoted && character === '\\') isEscaped = true
    else if (character === '"') isQuoted = !isQuoted
    else if (isQuoted) continue
    else if (character === '<') isInBrackets = true
    else if (character === '>') isInBrackets = false
    else if (!isInBrackets && SEPARATORS.includes(character)) {
      entries.push(header.slice(start, position))
      start = position + 1
    }
  }
  return [...entries, header.slice(start)]
}

const withoutQuotationMarks = (name: string): string => {
  const trimmed = name.trim()
  const isQuoted = trimmed.length > 1 && trimmed.startsWith('"') && trimmed.endsWith('"')
  return isQuoted ? trimmed.slice(1, -1).replace(ESCAPED_CHARACTER, '$1').trim() : trimmed
}

const readEntry = (entry: string): Person[] => {
  const bracket = entry.lastIndexOf('<')
  const inBrackets = bracket < 0 ? '' : (entry.slice(bracket + 1).split('>', 1)[0] ?? '').trim()
  if (ADDRESS.test(inBrackets)) {
    return [{ name: withoutQuotationMarks(entry.slice(0, bracket)) || inBrackets, address: inBrackets }]
  }
  const address = entry.split(SPACES_AND_COLONS).find((word) => ADDRESS.test(word))
  return address === undefined ? [] : [{ name: address, address }]
}

export const readAddressList = (header: string): Person[] => splitIntoEntries(header).flatMap(readEntry)
