import { wordsIn } from './words.ts'

export const LANGUAGES = ['english', 'german', 'french', 'spanish', 'dutch', 'polish'] as const

export type Language = (typeof LANGUAGES)[number]

const wordSet = (words: string): Set<string> => new Set(words.split(' '))

const COMMON_WORDS: Record<Language, Set<string>> = {
  english: wordSet(
    'the and you for is are we will your our please thank thanks with this of to it have has can hello dear from not that as be at no if or on in',
  ),
  german: wordSet(
    'der die das den dem und ist sind wir sie für ihre ihr mit nicht bitte vielen dank zu auf wird haben von hallo ein eine einen es uns an in am',
  ),
  french: wordSet(
    'le la les et est nous vous pour votre vos merci avec des du de un une dans que sur pas bonjour ne sont au aux ou en',
  ),
  spanish: wordSet(
    'el la los las y es para su gracias por con del de que una en hola no se está al lo le nos son usted buenos',
  ),
  dutch: wordSet(
    'de het een en is wij we voor u uw met niet bedankt dank van op dat zijn wordt hebben beste onze ons aan om in te',
  ),
  polish: wordSet(
    'i w z na jest do nie się to dziękuję dziękujemy proszę dla o za że pan pani dzień dobry czy od po są będzie oraz mają tym',
  ),
}

export const guessLanguage = (text: string): Language => {
  const words = wordsIn(text)
  const scores = LANGUAGES.map((language) => words.filter((word) => COMMON_WORDS[language].has(word)).length)
  return LANGUAGES[scores.indexOf(Math.max(...scores))] ?? 'english'
}
