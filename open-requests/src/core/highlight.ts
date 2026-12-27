export type MarkedText = { before: string; question: string; after: string }

const matchIgnoringSpacesAndCapitals = (text: string, quote: string): RegExpMatchArray | null => {
  const words = quote.split(/\s+/).filter((word) => word !== '')
  const pattern = words.map((word) => word.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')).join('\\s+')
  return pattern === '' ? null : text.match(new RegExp(pattern, 'iu'))
}

export const splitAtQuote = (text: string, quote: string): MarkedText => {
  const match = matchIgnoringSpacesAndCapitals(text, quote)
  if (match?.index === undefined) return { before: text, question: '', after: '' }
  const [question] = match
  return { before: text.slice(0, match.index), question, after: text.slice(match.index + question.length) }
}
