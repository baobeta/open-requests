import { isSameAddress } from './addresses.ts'
import { isAnswerFor } from './answerReceiver.ts'
import { findCalledClients, findCalledColleagues } from './calledRoles.ts'
import type { Person } from './mail.ts'
import { findNamedTimes } from './promisedTimes.ts'
import { findRole, ROLE_NOT_KNOWN, type FoundRole, type PersonRole } from './roles.ts'

export type AskedMessage = { to: string; copyTo: string | null; text: string }

export type PeopleOfRequest = { askerAddress: string; colleagues: Person[]; names: string[]; roles: PersonRole[] }

const listWords = (words: string[]): string => words.map((word) => `"${word}"`).join(', ')

const checkTimes = (messages: AskedMessage[], { askerAddress, names }: PeopleOfRequest): string[] =>
  messages.flatMap((message, index) => {
    const times = isAnswerFor(message, askerAddress) ? findNamedTimes(message.text, names) : []
    return times.length === 0
      ? []
      : [
          `Message ${index + 1} names a time to the person who waits for the answer: ${listWords(times)}. Nobody knows when the answer comes, so leave this out and say only that you will write as soon as you have it`,
        ]
  })

const describeRole = (called: string, role: FoundRole): string =>
  role === ROLE_NOT_KNOWN
    ? `${called} as far as we know. Their role is not known. Use only their name instead`
    : `${called}. Their role is ${role}. Use their name or this role instead`

const checkClients = (messages: AskedMessage[], { askerAddress, roles }: PeopleOfRequest): string[] => {
  const role = findRole({ address: askerAddress }, roles)
  if (role === 'client') return []
  return messages.flatMap(({ text }, index) => {
    const words = findCalledClients(text)
    return words.length === 0
      ? []
      : [
          `Message ${index + 1} says ${listWords(words)}, but the person who asked is ${describeRole('no client', role)}`,
        ]
  })
}

const checkColleagues = (messages: AskedMessage[], { askerAddress, colleagues, roles }: PeopleOfRequest): string[] => {
  const helper = messages.find((message) => !isAnswerFor(message, askerAddress))
  if (helper === undefined) return []
  if (colleagues.some(({ address }) => isSameAddress(address, helper.to))) return []
  const role = findRole({ address: helper.to }, roles)
  if (role === 'colleague') return []
  return messages.flatMap(({ text }, index) => {
    const words = findCalledColleagues(text)
    return words.length === 0
      ? []
      : [
          `Message ${index + 1} says ${listWords(words)}, but the person who can help is ${describeRole('no colleague', role)}`,
        ]
  })
}

export const checkAskMessages = (messages: AskedMessage[], people: PeopleOfRequest): string[] => [
  ...checkTimes(messages, people),
  ...checkClients(messages, people),
  ...checkColleagues(messages, people),
]
