import { isSameAddress } from './addresses.ts'
import { isAnswerFor } from './answerReceiver.ts'
import { findClearLanguage, findPossibleLanguages } from './clearLanguage.ts'
import { findNamedLanguages } from './languageNames.ts'
import type { Language } from './languages.ts'
import type { Email } from './mail.ts'
import { ownWordsOf } from './ownWords.ts'
import { withoutQuotedWords } from './quotes.ts'
import { wordsIn } from './words.ts'

type WrittenMessage = { to: string; copyTo: string | null; text: string }

type Conversation = { askerAddress: string; emails: Email[] }

type WantedLanguages = { languages: Language[]; because: string }

const LANGUAGE_FOR_NEW_PEOPLE: Language = 'english'

const nameOf = (language: Language): string => language.charAt(0).toUpperCase() + language.slice(1)

const namesOf = (languages: Language[]): string => languages.map(nameOf).join(' or ')

const readOwnWords = (address: string, emails: Email[]): string[] =>
  emails
    .filter(({ from }) => isSameAddress(from.address, address))
    .map(({ body }) => ownWordsOf(body))
    .filter((words) => wordsIn(words).length > 0)

const findWantedLanguages = (
  message: WrittenMessage,
  { askerAddress, emails }: Conversation,
): WantedLanguages | null => {
  const wordsOfReceiver = readOwnWords(message.to, emails)
  const wordsOfAsker = readOwnWords(askerAddress, emails)
  const lastWords = wordsOfReceiver.at(-1) ?? wordsOfAsker.at(-1) ?? ''
  const written = findPossibleLanguages(lastWords)
  if (written.length === 0) return null
  const named = [...wordsOfReceiver, ...wordsOfAsker].flatMap(findNamedLanguages)
  const hasReceiverWritten = wordsOfReceiver.length > 0
  const alwaysAllowed = hasReceiverWritten || isAnswerFor(message, askerAddress) ? [] : [LANGUAGE_FOR_NEW_PEOPLE]
  return {
    languages: [...new Set([...alwaysAllowed, ...written, ...named])],
    because: hasReceiverWritten
      ? `${message.to} wrote their last email in this thread in ${namesOf(written)}`
      : `${message.to} has written no own words in this thread, and the person who asked wrote last in ${namesOf(written)}`,
  }
}

export const checkMessageLanguages = (messages: WrittenMessage[], conversation: Conversation): string[] =>
  messages.flatMap((message, index) => {
    const wanted = findWantedLanguages(message, conversation)
    const written = findClearLanguage(withoutQuotedWords(message.text))
    return wanted === null || written === null || wanted.languages.includes(written)
      ? []
      : [
          `Message ${index + 1} is written in ${nameOf(written)}, but ${wanted.because}. Write this message in ${namesOf(wanted.languages)}`,
        ]
  })
