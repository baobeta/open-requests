import type { Place } from './phrases.ts'
import { withoutHiddenCharacters } from './words.ts'

const ADDRESS_CHARACTER = '[^\\s<>()"\\[\\]]'
export const EMAIL_ADDRESS = "(?<![\\p{L}\\p{N}._%+'-])[\\p{L}\\p{N}._%+'-]+@[\\p{L}\\p{N}.-]*[\\p{L}\\p{N}]"
const ADDRESS_WITH_SCHEME = `(?<![a-z0-9+.-])[a-z][a-z0-9+.-]*://${ADDRESS_CHARACTER}+`
const ADDRESS_WITHOUT_SCHEME = `(?<![\\p{L}\\p{N}.-])(?:[\\p{L}\\p{N}-]+\\.)+\\p{L}{2,}(?::\\d+)?(?:[/?#]${ADDRESS_CHARACTER}*)?`
const ADDRESS = new RegExp(`${EMAIL_ADDRESS}|${ADDRESS_WITH_SCHEME}|${ADDRESS_WITHOUT_SCHEME}`, 'giu')

const ANY_EMAIL_ADDRESS = new RegExp(EMAIL_ADDRESS, 'giu')

const MARKS_BEFORE_ADDRESS = /^['_]+/
const PUNCTUATION_AFTER_ADDRESS = /[.,;:!?'*_]+$/

const addressesIn = (text: string): string[] =>
  (withoutHiddenCharacters(text).match(ADDRESS) ?? []).map((address) => address.replace(PUNCTUATION_AFTER_ADDRESS, ''))

const comparable = (address: string): string =>
  address.includes('@') && !address.includes('/')
    ? address.toLowerCase()
    : address
        .replace(/^https?:\/\//i, '')
        .replace(/^www\./i, '')
        .replace(/\/$/, '')

export const isSameAddress = (first: string, second: string): boolean => first.toLowerCase() === second.toLowerCase()

const withoutMarksAround = (address: string, textAfter: string): string => {
  const [marks = ''] = MARKS_BEFORE_ADDRESS.exec(address) ?? []
  return textAfter.startsWith(marks) ? address.slice(marks.length) : address
}

export const findPlacesOfAddress = (text: string, address: string): Place[] =>
  [...text.matchAll(ANY_EMAIL_ADDRESS)].flatMap(({ 0: written, index }) => {
    const end = index + written.length
    const inside = withoutMarksAround(written, text.slice(end))
    return [written, inside].some((found) => isSameAddress(found, address))
      ? [{ start: end - address.length, end }]
      : []
  })

export const containsEmailAddress = (text: string, address: string): boolean =>
  findPlacesOfAddress(withoutHiddenCharacters(text), address).length > 0

export const findUnknownAddresses = (message: string, material: string[]): string[] => {
  const known = new Set(material.flatMap(addressesIn).map(comparable))
  return [...new Set(addressesIn(message))].filter((address) => !known.has(comparable(address)))
}

export const withoutAddresses = (text: string): string => withoutHiddenCharacters(text).replace(ADDRESS, ' | ')
