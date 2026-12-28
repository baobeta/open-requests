const LETTER_MARKS = /\p{M}/gu

const simplify = (text: string): string => text.normalize('NFD').replace(LETTER_MARKS, '').toLowerCase()

export const matchesSearch = (search: string, texts: string[]): boolean => {
  const searched = simplify(texts.join('\n'))
  return simplify(search)
    .split(/\s+/)
    .every((word) => searched.includes(word))
}
