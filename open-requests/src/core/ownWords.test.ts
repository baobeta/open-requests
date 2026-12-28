import { expect, test } from 'vitest'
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
])('leaves out everything below %s', (_name, line) => {
  const own = ownWordsOf(`Hello Mia,\nsee below.\n\n${line}\n\n${WISH}`)
  expect(own).toContain('see below.')
  expect(own).not.toContain(WISH)
  expect(own).not.toContain('Eva Lund')
})

test('leaves out marked lines and keeps the answer below them', () => {
  const own = ownWordsOf(`On 4 November 2026, Eva Lund <eva@other.example>\nwrote:\n> ${WISH}\n> Eva\n\nPlease ask Tom instead.`)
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
