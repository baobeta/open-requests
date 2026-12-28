import { expect, test } from 'vite-plus/test'
import { ownWordsOf } from './ownWords.ts'

const WISH = 'Please send it to Nils.'

test.each([
  ['a forwarded email', '---------- Forwarded message ----------'],
  ['a German forwarded email', '----- Weitergeleitete Nachricht -----'],
  ['an original message', '-----Original message-----'],
  ['a forwarded email from a phone', 'Begin forwarded message:'],
  ['the sender line of an older email', 'From: Eva Lund <eva@other.example>'],
  ['a German sender line', 'Von: Eva Lund'],
  ['a sender line in bold', '*From:* Eva Lund'],
  ['an older email without marks', 'On 4 November 2026, Eva Lund wrote:'],
  ['an older German email without marks', 'Am 04.11.2026 um 09:00 schrieb Eva Lund:'],
  ['an older French email without marks', 'Le 4 novembre 2026, Eva Lund a écrit :'],
  ['a French line with separated accents', 'Le 4 novembre 2026, Eva Lund a écrit :'.normalize('NFD')],
  ['a German line that ends with the verb', 'Eva Lund <eva@other.example> hat am 04.11.2026 09:00 geschrieben:'],
  ['a German line that starts with the date', 'Am 4. November 2026 hat Eva Lund geschrieben:'],
  ['a line that says who writes', 'Eva Lund <eva@other.example> writes:'],
  ['a line without a day', 'Eva Lund wrote:'],
  ['a Spanish line', 'El 4/11/2026, Eva Lund escribió:'],
  ['a Spanish line with two verbs', 'El 4/11/2026, Eva Lund ha escrito:'],
  ['a Dutch line', 'Op 4 november 2026 schreef Eva Lund:'],
  [
    'a Dutch line that ends with the verb',
    'Op 4 nov 2026, om 10:00 heeft Eva Lund <eva@other.example> het volgende geschreven:',
  ],
  ['a Dutch line that ends with the verb and has no address', 'Op 4 nov 2026 heeft Eva Lund het volgende geschreven:'],
  ['a Polish line', 'Dnia 4 listopada 2026 Eva Lund napisała:'],
  ['a Polish line that says who writes', 'W dniu 4.11.2026 o 10:00, Eva Lund pisze:'],
  [
    'a Polish line from a phone',
    'Wiadomość napisana przez Eva Lund <eva@other.example> w dniu 4 lis 2026, o godz. 10:00:',
  ],
  ['a line with only a date and an address', '4 Nov 2026, 10:00, Eva Lund <eva@other.example>:'],
  ['a line with the date in digits and an address', '2026-11-04 10:00 GMT+01:00 Eva Lund <eva@other.example>:'],
  ['a head that starts with the date', 'Date: 4 Nov 2026\nSubject: Eva Lund and the cable'],
  ['a head in German that starts with the date', 'Gesendet: Mittwoch, 4. November 2026\nAn: Eva Lund'],
  ['a French forwarded email', 'Message transféré :'],
  ['a Spanish forwarded email', 'Mensaje reenviado:'],
  ['a Dutch forwarded email', 'Doorgestuurd bericht:'],
  ['a Polish forwarded email', 'Wiadomość przekazana dalej:'],
  ['a French original message', "-----Message d'origine-----"],
  ['a Spanish original message', '-----Mensaje original-----'],
  ['a Dutch original message', '-----Oorspronkelijk bericht-----'],
  ['a Polish original message', '-----Oryginalna wiadomość-----'],
  ['a French or Spanish sender line', 'De: Eva Lund'],
  ['a Dutch sender line', 'Van: Eva Lund'],
  ['a Polish sender line', 'Od: Eva Lund'],
])('leaves out everything below %s', (_name, line) => {
  const own = ownWordsOf(`Hello Mia,\nsee below.\n\n${line}\n\n${WISH}`)
  expect(own).toContain('see below.')
  expect(own).not.toContain(WISH)
  expect(own).not.toContain('Eva Lund')
})

test('leaves out marked lines and keeps the answer below them', () => {
  const own = ownWordsOf(
    `On 4 November 2026, Eva Lund <eva@other.example>\nwrote:\n> ${WISH}\n> Eva\n\nPlease ask Tom instead.`,
  )
  expect(own).not.toContain(WISH)
  expect(own).not.toContain('Eva')
  expect(own).toContain('Please ask Tom instead.')
})

test('keeps an email without older mail as it is', () => {
  const body = `Dear Mia,\n${WISH}\n- first point\n- second point\n\nBest from Bonn\nAnna`
  expect(ownWordsOf(body)).toBe(body)
})

test('words around a marked line do not become one sentence', () => {
  expect(ownWordsOf('Please send it\n> older words\nto Nils.')).not.toMatch(/send it\s+to Nils/)
})

test.each([
  'As I wrote:',
  'As I wrote on 4 November 2026:',
  'Wie ich schon schrieb, hier noch einmal die Bitte:',
  'Comme je vous ai écrit :',
  'Zoals ik al schreef:',
  '** Important **',
  '--- Second question ---',
  'Date: 4 November 2026',
])('keeps the words below a line of the same person: %s', (line) => {
  expect(ownWordsOf(`${line}\n${WISH}`)).toContain(WISH)
})

test('an older email still counts as older when the same person writes "I" above it', () => {
  const own = ownWordsOf(`On Monday I was away.\nOn 4 November 2026, Eva Lund\nwrote:\n${WISH}`)
  expect(own).not.toContain(WISH)
})

test('reads accents, line ends and hidden characters in one way', () => {
  expect(ownWordsOf('H\u00e9l\u00e8ne\r\nLef\u200b\u00e8vre'.normalize('NFD'))).toBe('H\u00e9l\u00e8ne\nLef\u00e8vre')
})

test.each([
  ['letters', 'a'.repeat(50_000)],
  ['spaces', ' '.repeat(50_000)],
  ['empty lines', '\n'.repeat(50_000)],
  ['dashes', '-'.repeat(50_000)],
  ['short lines', 'On 4 November we met\n'.repeat(5_000)],
])('reads very long text with many %s without delay', (_name, text) => {
  const start = performance.now()
  ownWordsOf(text)
  expect(performance.now() - start).toBeLessThan(1000)
})
