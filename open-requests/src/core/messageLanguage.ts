import { isSameAddress } from './addresses.ts'
import { isAnswerFor } from './answerReceiver.ts'
import { findClearLanguage, findPossibleLanguages } from './clearLanguage.ts'
import type { Language } from './languages.ts'
import type { Email } from './mail.ts'
import { ownWordsOf } from './ownWords.ts'
import { wordsIn } from './words.ts'

type WrittenMessage = { to: string; copyTo: string | null; text: string }

type Conversation = { askerAddress: string; emails: Email[] }

type WantedLanguages = { languages: Language[]; because: string }

const LANGUAGE_FOR_NEW_PEOPLE: Language = 'english'

const nameOf = (language: Language): string => language.charAt(0).toUpperCase() + language.slice(1)

const namesOf = (languages: Language[]): string => languages.map(nameOf).join(' or ')

const findLastOwnWords = (address: string, emails: Email[]): string | undefined =>
  emails
    .filter(({ from }) => isSameAddress(from.address, address))
    .map(({ body }) => ownWordsOf(body))
    .findLast((words) => wordsIn(words).length > 0)

const findWantedLanguages = (message: WrittenMessage, { askerAddress, emails }: Conversation): WantedLanguages | null => {
  const wordsOfReceiver = findLastOwnWords(message.to, emails)
  const languages = findPossibleLanguages(wordsOfReceiver ?? findLastOwnWords(askerAddress, emails) ?? '')
  if (languages.length === 0) return null
  if (wordsOfReceiver !== undefined)
    return { languages, because: `${message.to} wrote their last email in this thread in ${namesOf(languages)}` }
  return {
    languages: isAnswerFor(message, askerAddress) ? languages : [...new Set([LANGUAGE_FOR_NEW_PEOPLE, ...languages])],
    because: `${message.to} has not written in this thread, and the person who asked wrote last in ${namesOf(languages)}`,
  }
}

export const checkMessageLanguages = (messages: WrittenMessage[], conversation: Conversation): string[] =>
  messages.flatMap((message, index) => {
    const wanted = findWantedLanguages(message, conversation)
    const written = findClearLanguage(message.text)
    return wanted === null || written === null || wanted.languages.includes(written)
      ? []
      : [
          `Message ${index + 1} is written in ${nameOf(written)}, but ${wanted.because}. Write this message in ${namesOf(wanted.languages)}`,
        ]
  })
