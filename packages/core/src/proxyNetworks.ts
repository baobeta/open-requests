import { z } from 'zod'

const NAMES_OF_NETWORKS = ['loopback', 'linklocal', 'uniquelocal']
const SHORTEST_PREFIX_OF_IPV4 = 8
const SHORTEST_PREFIX_OF_IPV6 = 32
const NUMBERS_IN_IPV6 = 8
const BITS_PER_NUMBER = 16
const VALUES_PER_BYTE = 256
const EVERY_IPV4_AS_IPV6 = '::ffff:0:0'
const BITS_BEFORE_IPV4 = 96

export const PROBLEM_OF_TRUSTED_PROXY = `TRUSTED_PROXY must be the IP address or the network of your own proxy and nothing else, for example 10.0.0.7 or 10.0.0.0/16. Several are separated by commas. Also possible: ${NAMES_OF_NETWORKS.join(', ')}. A network cannot be larger than /${SHORTEST_PREFIX_OF_IPV4}, or /${SHORTEST_PREFIX_OF_IPV6} with IPv6`

const ipAddressSchema = z.union([z.ipv4(), z.ipv6()])
const ipv4NetworkSchema = z.cidrv4()
const ipv6NetworkSchema = z.cidrv6()

const writeBits = (number: number): string => number.toString(2).padStart(BITS_PER_NUMBER, '0')

const readNumbers = (part: string): number[] =>
  part
    .split(':')
    .filter((number) => number !== '')
    .flatMap((number) => {
      if (!number.includes('.')) return [Number.parseInt(number, 16)]
      const [first = 0, second = 0, third = 0, fourth = 0] = number.split('.').map(Number)
      return [first * VALUES_PER_BYTE + second, third * VALUES_PER_BYTE + fourth]
    })

const writeBitsOfAddress = (address: string): string => {
  const [start = [], end = []] = address.split('::').map(readNumbers)
  const leftOut = Array.from({ length: NUMBERS_IN_IPV6 - start.length - end.length }, () => 0)
  return [...start, ...leftOut, ...end].map(writeBits).join('')
}

const holdsIpv4 = (address: string, prefix: number): boolean => {
  const compared = Math.min(prefix, BITS_BEFORE_IPV4)
  return writeBitsOfAddress(address).slice(0, compared) === writeBitsOfAddress(EVERY_IPV4_AS_IPV6).slice(0, compared)
}

const isSmallNetwork = (text: string): boolean => {
  const [address = '', prefixText] = text.split('/')
  const prefix = Number(prefixText)
  if (ipv4NetworkSchema.safeParse(text).success) return prefix >= SHORTEST_PREFIX_OF_IPV4
  if (!ipv6NetworkSchema.safeParse(text).success) return false
  return prefix >= (holdsIpv4(address, prefix) ? BITS_BEFORE_IPV4 + SHORTEST_PREFIX_OF_IPV4 : SHORTEST_PREFIX_OF_IPV6)
}

export const isProxy = (text: string): boolean =>
  NAMES_OF_NETWORKS.includes(text) || ipAddressSchema.safeParse(text).success || isSmallNetwork(text)
