import { expect, test } from 'vite-plus/test'
import { sentenceFinderFor } from './sentences.ts'

const sentenceAround = (written: string, words: string): string => {
  const start = written.indexOf(words)
  const { before, question, after } = sentenceFinderFor(written)({ start, end: start + words.length })
  expect(question).toBe(words)
  return before + question + after
}

test.each([
  [
    'one sentence of three',
    'Hello Mia. Please do not send it to Nils. Thanks!',
    'to Nils',
    'Please do not send it to Nils.',
  ],
  [
    'a sentence with a title',
    'Hello. Please do not send it to Mr. Lind. Thanks!',
    'Lind',
    'Please do not send it to Mr. Lind.',
  ],
  ['a sentence with an initial', 'Hello. Never write to K. Lind. Thanks!', 'Lind', 'Never write to K. Lind.'],
  [
    'a sentence with a German date',
    'Hallo. Bitte nicht vor dem 4. November an Nils senden. Danke!',
    'an Nils',
    'Bitte nicht vor dem 4. November an Nils senden.',
  ],
  ['a sentence with an address', 'Send it to nils@notary.example. Thanks!', 'Send', 'Send it to nils@notary.example.'],
  [
    'a sentence over two lines',
    'Hello Mia,\n\nplease do not\nsend it to Nils. Thanks!',
    'to Nils',
    'please do not\nsend it to Nils.',
  ],
  ['a quote that ends with the full stop', 'Send it to Nils. Thanks!', 'to Nils.', 'Send it to Nils.'],
  [
    'two sentences for words from both',
    'Hello. Ask my clerk. He is Nils. Thanks!',
    'clerk. He',
    'Ask my clerk. He is Nils.',
  ],
  [
    'the heading above a list',
    'Hello.\nDo not send it to:\n- Tom\n- Nils\n\nThanks',
    'Nils',
    'Do not send it to:\n…\n- Nils',
  ],
  ['nothing from behind words that were left out', 'Do not ask\n|\nTom or Nils', 'Nils', 'Tom or Nils'],
])('shows %s', (_name, written, words, sentence) => {
  expect(sentenceAround(written, words)).toBe(sentence)
})
