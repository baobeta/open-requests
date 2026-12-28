import { containsEmailAddress, isSameAddress } from './addresses.ts'
import type { Email, Person } from './mail.ts'
import { ownWordsOf } from './ownWords.ts'
import { findPassages } from './passage.ts'
import { findPeopleWithAddress, isNamedIn } from './personNames.ts'

export type AnswerMessage = { to: string; copyTo: string | null }

type QuotedWords = { sourceId: string; quote: string }

export type AnswerMaterial = {
  asker: Person
  emails: Email[]
  peopleOfRequest: Person[]
  sources: QuotedWords[]
}

export const isAnswerFor = ({ to, copyTo }: AnswerMessage, askerAddress: string): boolean =>
  copyTo !== null || isSameAddress(to, askerAddress)

const emailsOf = (emails: Email[], { address }: Person): Email[] =>
  emails.filter(({ from }) => isSameAddress(from.address, address))

export const findPeopleNamedBy = (asker: Person, emails: Email[]): Person[] =>
  emailsOf(emails, asker).flatMap(({ body }) => findPeopleWithAddress(ownWordsOf(body)).map(({ person }) => person))

const findOwnQuotes = ({ asker, emails, sources }: AnswerMaterial): string[] => {
  const ownEmails = emailsOf(emails, asker)
  return sources.flatMap(({ sourceId, quote }) => {
    const email = ownEmails.find(({ id }) => id === sourceId)
    return email ? findPassages(ownWordsOf(email.body), quote).map(({ question }) => question) : []
  })
}

const namesReceiver = (words: string, to: string, { asker, emails, peopleOfRequest }: AnswerMaterial): boolean => {
  const knownPeople = [...peopleOfRequest, ...findPeopleNamedBy(asker, emails)]
  return (
    containsEmailAddress(words, to) ||
    knownPeople.some((person) => isSameAddress(person.address, to) && isNamedIn(words, person, knownPeople))
  )
}

export const findQuotedWish = ({ to, copyTo }: AnswerMessage, material: AnswerMaterial): string | null =>
  copyTo === null ? null : (findOwnQuotes(material).find((words) => namesReceiver(words, to, material)) ?? null)

const isGivenAddress = (to: string, { emails, peopleOfRequest }: AnswerMaterial): boolean =>
  peopleOfRequest.some(({ address }) => isSameAddress(address, to)) ||
  emails.some(({ body }) => containsEmailAddress(body, to))

const describeProblemOfWish = (message: AnswerMessage, material: AnswerMaterial): string | null => {
  if (!isGivenAddress(message.to, material))
    return `nobody gave this address. It must stand in the thread, in the contacts or in an email of ${material.asker.address}`
  if (findOwnQuotes(material).length === 0)
    return `no source quotes ${material.asker.address} asking for this. Quote the words of their own email that name this person. Words of other people, of project files and of forwarded or older emails do not count`
  if (findQuotedWish(message, material) === null)
    return `the quoted words of ${material.asker.address} do not name this person, or more than one known person has this name. Quote the words that have the address or the whole name`
  return null
}

const checkCopy = (copyTo: string, position: number, { address }: Person): string[] =>
  isSameAddress(copyTo, address)
    ? []
    : [
        `Message ${position} has "${copyTo}" in copy. Only the person who asked can be in copy. Write only ${address} in copyTo`,
      ]

const checkWish = (message: AnswerMessage, position: number, material: AnswerMaterial): string[] => {
  const problem = describeProblemOfWish(message, material)
  return problem === null
    ? []
    : [
        `Message ${position} goes to "${message.to}", but ${problem}. Otherwise write to ${material.asker.address} with null in copyTo, and say in the reason what the project manager must do by hand`,
      ]
}

export const checkAnswerReceiver = (message: AnswerMessage, position: number, material: AnswerMaterial): string[] => {
  const { to, copyTo } = message
  const { asker } = material
  if (isSameAddress(to, asker.address))
    return copyTo === null
      ? []
      : [
          `Message ${position} goes to ${asker.address}, the person who asked, so it has nobody in copy. Write null in copyTo`,
        ]
  if (copyTo === null)
    return [
      `Message ${position} goes to "${to}". It must go to ${asker.address}, the person who asked. Write only this address, with null in copyTo. Only when this person asks in their own email to send the answer to somebody else, write that one address in to and ${asker.address} in copyTo, and quote the words that ask for it as a source`,
    ]
  return [...checkCopy(copyTo, position, asker), ...checkWish(message, position, material)]
}
