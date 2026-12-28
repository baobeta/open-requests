import { containsEmailAddress, findPlacesOfAddress, isSameAddress } from './addresses.ts'
import type { MarkedText } from './highlight.ts'
import { isOutside, type Email, type Person } from './mail.ts'
import { isNegativeAround } from './negativeWords.ts'
import { ownWordsOf } from './ownWords.ts'
import { findQuotePlaces } from './passage.ts'
import { findMentionsOf, findPeopleWithAddress, findPlacesOfPerson } from './personNames.ts'
import { overlaps, placesOf, wholeWords, wordList, type Place } from './phrases.ts'
import { sentenceFinderFor } from './sentences.ts'

export type AnswerMessage = { to: string; copyTo: string | null }

export type Wish = { words: string; laterWords: string[] }

type QuotedWords = { sourceId: string; quote: string }

export type AnswerMaterial = {
  asker: Person
  emails: Email[]
  peopleOfRequest: Person[]
  sources: QuotedWords[]
}

type OwnEmail = { id: string; words: string; findSentence: (place: Place) => MarkedText }

type QuotedPlace = { email: OwnEmail; laterEmails: OwnEmail[]; quoted: Place }

type NamedPlace = QuotedPlace & { named: Place }

const WORDS_FOR_ME = wordList('me mich moi mí mi mij mnie')
const SAYS_WHO_GETS_IT = wholeWords(
  `(?:to|an|à|a|aan|naar|do|only|just|nur|seulement|solo|sólo|alleen|tylko)\\s+(?:${WORDS_FOR_ME})|mir|instead|stattdessen|plutôt|à\\s+la\\s+place|en\\s+su\\s+lugar|in\\s+plaats\\s+daarvan|zamiast`,
)

export const isAnswerFor = ({ to, copyTo }: AnswerMessage, askerAddress: string): boolean =>
  copyTo !== null || isSameAddress(to, askerAddress)

const readOwnEmails = ({ address }: Person, emails: Email[]): OwnEmail[] =>
  emails
    .filter(({ from }) => isSameAddress(from.address, address))
    .map(({ id, body }) => {
      const words = ownWordsOf(body)
      return { id, words, findSentence: sentenceFinderFor(words) }
    })

const findRecommendedPeople = ({ words, findSentence }: OwnEmail): Person[] =>
  findPeopleWithAddress(words)
    .filter(({ place }) => !isNegativeAround(findSentence(place)))
    .map(({ person }) => person)

export const findPeopleNamedBy = (asker: Person, emails: Email[]): Person[] =>
  readOwnEmails(asker, emails).flatMap(findRecommendedPeople)

const isSamePerson = (first: Person, second: Person): boolean =>
  first.name === second.name && isSameAddress(first.address, second.address)

const findKnownPeople = (ownEmails: OwnEmail[], { peopleOfRequest }: AnswerMaterial): Person[] => {
  const people = [...peopleOfRequest, ...ownEmails.flatMap(findRecommendedPeople)]
  return people.filter((person, index) => people.findIndex((other) => isSamePerson(person, other)) === index)
}

const findPlacesWithAddress = (words: string, address: string): Place[] => {
  const withName = findPeopleWithAddress(words)
    .filter(({ person }) => isSameAddress(person.address, address))
    .map(({ place }) => place)
  const alone = findPlacesOfAddress(words, address).filter((place) => !withName.some((other) => overlaps(place, other)))
  return [...withName, ...alone]
}

const findQuotedPlaces = (ownEmails: OwnEmail[], sources: QuotedWords[]): QuotedPlace[] =>
  ownEmails.flatMap((email, position) =>
    sources
      .filter(({ sourceId }) => sourceId === email.id)
      .flatMap(({ quote }) => findQuotePlaces(email.words, quote))
      .map((quoted) => ({ email, laterEmails: ownEmails.slice(position + 1), quoted })),
  )

const findNamedPlaces = (
  to: string,
  quotedPlaces: QuotedPlace[],
  ownEmails: OwnEmail[],
  knownPeople: Person[],
): NamedPlace[] => {
  const receivers = knownPeople.filter(({ address }) => isSameAddress(address, to))
  const everythingWritten = ownEmails.map(({ words }) => words)
  const placesByEmail = new Map(
    [...new Set(quotedPlaces.map(({ email }) => email))].map(({ id, words }) => [
      id,
      [
        ...findPlacesWithAddress(words, to),
        ...receivers.flatMap((receiver) => findPlacesOfPerson(words, receiver, knownPeople, everythingWritten)),
      ],
    ]),
  )
  return quotedPlaces.flatMap((quotedPlace) =>
    (placesByEmail.get(quotedPlace.email.id) ?? [])
      .filter((named) => overlaps(named, quotedPlace.quoted))
      .map((named) => ({ ...quotedPlace, named })),
  )
}

const findMentionsOfReceiver = (words: string, to: string, knownPeople: Person[]): Place[] => [
  ...findPlacesWithAddress(words, to),
  ...knownPeople.filter(({ address }) => isSameAddress(address, to)).flatMap((person) => findMentionsOf(words, person)),
]

const isTakenBack = ({ email, laterEmails, named }: NamedPlace, to: string, knownPeople: Person[]): boolean => {
  const isAgainst = ({ words, findSentence }: OwnEmail, from: number): boolean =>
    findMentionsOfReceiver(words, to, knownPeople).some(
      (place) => place.start >= from && isNegativeAround(findSentence(place)),
    )
  return isAgainst(email, named.end) || laterEmails.some((laterEmail) => isAgainst(laterEmail, 0))
}

const writeSentence = ({ before, question, after }: MarkedText): string => (before + question + after).trim()

const findLaterWords = (
  { email, laterEmails }: NamedPlace,
  endOfWish: number,
  to: string,
  asker: Person,
  knownPeople: Person[],
): string[] => {
  const peopleWhoDoNotCount = [asker, { address: to }, ...knownPeople.filter((person) => !isOutside(person))]
  const otherReceivers = knownPeople.filter(
    (person) => !peopleWhoDoNotCount.some(({ address }) => isSameAddress(address, person.address)),
  )
  const findSentencesAboutReceiver = ({ words, findSentence }: OwnEmail, from: number): string[] =>
    [
      ...findMentionsOfReceiver(words, to, knownPeople),
      ...otherReceivers.flatMap((person) => [
        ...findPlacesWithAddress(words, person.address),
        ...findPlacesOfPerson(words, person, knownPeople),
      ]),
      ...placesOf(words, SAYS_WHO_GETS_IT),
    ]
      .filter(({ start }) => start >= from)
      .toSorted((first, second) => first.start - second.start)
      .map((place) => writeSentence(findSentence(place)))
  const sentences = [
    ...findSentencesAboutReceiver(email, endOfWish),
    ...laterEmails.flatMap((laterEmail) => findSentencesAboutReceiver(laterEmail, 0)),
  ]
  return [...new Set(sentences)]
}

type FoundWish = { outcome: 'found'; wish: Wish } | { outcome: 'not quoted' | 'not named' | 'against receiver' }

const findWish = (to: string, material: AnswerMaterial): FoundWish => {
  const ownEmails = readOwnEmails(material.asker, material.emails)
  const quotedPlaces = findQuotedPlaces(ownEmails, material.sources)
  if (quotedPlaces.length === 0) return { outcome: 'not quoted' }
  const knownPeople = findKnownPeople(ownEmails, material)
  const namedPlaces = findNamedPlaces(to, quotedPlaces, ownEmails, knownPeople)
  if (namedPlaces.length === 0) return { outcome: 'not named' }
  const lastWish = namedPlaces.findLast(
    (place) => !isNegativeAround(place.email.findSentence(place.named)) && !isTakenBack(place, to, knownPeople),
  )
  if (lastWish === undefined) return { outcome: 'against receiver' }
  const { email, quoted, named } = lastWish
  const place = { start: Math.min(quoted.start, named.start), end: Math.max(quoted.end, named.end) }
  const sentence = email.findSentence(place)
  const laterWords = findLaterWords(lastWish, place.end + sentence.after.length, to, material.asker, knownPeople)
  return { outcome: 'found', wish: { words: writeSentence(sentence), laterWords } }
}

export const findQuotedWish = ({ to, copyTo }: AnswerMessage, material: AnswerMaterial): Wish | null => {
  const found = copyTo === null ? null : findWish(to, material)
  return found?.outcome === 'found' ? found.wish : null
}

const isGivenAddress = (to: string, { emails, peopleOfRequest }: AnswerMaterial): boolean =>
  peopleOfRequest.some(({ address }) => isSameAddress(address, to)) ||
  emails.some(({ body }) => containsEmailAddress(body, to))

const describeProblemOfWish = (message: AnswerMessage, material: AnswerMaterial): string | null => {
  if (!isGivenAddress(message.to, material))
    return `nobody gave this address. It must stand in the thread, in the contacts or in an email of ${material.asker.address}`
  const { address } = material.asker
  switch (findWish(message.to, material).outcome) {
    case 'found':
      return null
    case 'not quoted':
      return `no source quotes ${address} asking for this. Quote the words of their own email that name this person. Words of other people, of project files and of forwarded or older emails do not count`
    case 'not named':
      return `the quoted words of ${address} do not name this person, or more than one known person has this name. Quote the whole sentence that has the address or the whole name. An address that stands only in words of somebody else does not count`
    case 'against receiver':
      return `the own words of ${address} ask not to write to this person`
  }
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
          `Message ${position} goes to ${asker.address}, the person who asked, so it has nobody in copy. Write null in copyTo. If the person who asked wants somebody in copy, say so in the reason, so that the project manager can add them by hand`,
        ]
  if (copyTo === null)
    return [
      `Message ${position} goes to "${to}". It must go to ${asker.address}, the person who asked. Write only this address, with null in copyTo. Only when this person asks in their own email to send the answer to somebody else, write that one address in to and ${asker.address} in copyTo, and quote the words that ask for it as a source`,
    ]
  return [...checkCopy(copyTo, position, asker), ...checkWish(message, position, material)]
}
