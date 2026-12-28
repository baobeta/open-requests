import { isSameAddress } from './addresses.ts'
import { isAnswerFor } from './answerReceiver.ts'
import { findClearLanguage } from './clearLanguage.ts'
import type { Language } from './languages.ts'
import type { Email } from './mail.ts'
import { ownWordsOf } from './ownWords.ts'
import { wordsIn } from './words.ts'

type WrittenMessage = { to: string; copyTo: string | null; text: string }

type Conversation = { askerAddress: string; emails: Email[] }

type WantedLanguage = { languages: Language[]; because: string }

const LANGUAGE_FOR_NEW_PEOPLE: Language = 'english'

const nameOf = (language: Language): string => language.charAt(0).toUpperCase() + language.slice(1)

const findLastOwnWords = (address: string, emails: Email[]): string | undefined =>
  emails
    .filter(({ from }) => isSameAddress(from.address, address))
    .map(({ body }) => ownWordsOf(body))
    .findLast((words) => wordsIn(words).length > 0)

const findWantedLanguage = (message: WrittenMessage, { askerAddress, emails }: Conversation): WantedLanguage | null => {
  const wordsOfReceiver = findLastOwnWords(message.to, emails)
  const language = findClearLanguage(wordsOfReceiver ?? findLastOwnWords(askerAddress, emails) ?? '')
  if (language === null) return null
  if (wordsOfReceiver !== undefined)
    return { languages: [language], because: `${message.to} wrote their last email in this thread in ${nameOf(language)}` }
  return {
    languages: isAnswerFor(message, askerAddress) ? [language] : [...new Set([LANGUAGE_FOR_NEW_PEOPLE, language])],
    because: `${message.to} has not written in this thread, and the person who asked wrote last in ${nameOf(language)}`,
  }
}

export const checkMessageLanguages = (messages: WrittenMessage[], conversation: Conversation): string[] =>
  messages.flatMap((message, index) => {
    const wanted = findWantedLanguage(message, conversation)
    const written = findClearLanguage(message.text)
    return wanted === null || written === null || wanted.languages.includes(written)
      ? []
      : [
          `Message ${index + 1} is written in ${nameOf(written)}, but ${wanted.because}. Write this message in ${wanted.languages.map(nameOf).join(' or ')}`,
        ]
  })
