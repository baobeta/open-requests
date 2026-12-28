import { expect, test } from 'vite-plus/test'
import { withoutQuotedEmails } from './quotedEmails.ts'

const REPLY = 'On Monday at ten.\n\nMia'

test.each([
  ['English', 'On Mon, Nov 2, 2026 at 9:00 AM Anna Roth <anna@client.example> wrote:'],
  ['English in two lines', 'On Mon, Nov 2, 2026 at 9:00 AM Anna Roth <anna@client.example>\nwrote:'],
  ['German', 'Am Mo., 2. Nov. 2026 um 09:00 Uhr schrieb Anna Roth <anna@client.example>:'],
  ['German in two lines', 'Am 02.11.2026 um 09:00 schrieb Anna Roth\n<anna@client.example>:'],
  ['Dutch', 'Op ma 2 nov. 2026 om 09:00 schreef Anna Roth <anna@client.example>:'],
  ['French', 'Le lun. 2 nov. 2026 à 09:00, Anna Roth <anna@client.example> a écrit :'],
  ['Spanish', 'El lun, 2 nov 2026 a las 9:00, Anna Roth (<anna@client.example>) escribió:'],
  ['the line of Outlook', '-----Original Message-----'],
  ['the German line of Outlook', '-----Ursprüngliche Nachricht-----'],
  [
    'the English block of Outlook',
    'From: Anna Roth <anna@client.example>\nSent: Monday, 2 November 2026 09:00\nTo: Mia',
  ],
  ['the bold block of Outlook', '*From:* Anna Roth <anna@client.example>\n*Sent:* Monday, 2 November 2026 09:00'],
  ['the German block of Outlook', 'Von: Anna Roth\n\nGesendet: Montag, 2. November 2026 09:00'],
  ['the Dutch block of Outlook', 'Van: Anna Roth\nVerzonden: maandag 2 november 2026 09:00'],
  [
    'the block of Outlook under a line',
    '________________________________\nFrom: Anna Roth\nSent: Monday, 2 November 2026',
  ],
])('removes the earlier email under a header: %s', (_name, header) => {
  expect(withoutQuotedEmails(`${REPLY}\n\n${header}\n\nWhen is the visit?\n> Older`)).toBe(REPLY)
})

test('keeps an answer that starts like a header, right above the header', () => {
  expect(withoutQuotedEmails('On Monday at ten.\nOn 2 Nov 2026 Anna Roth wrote:\n> When?')).toBe('On Monday at ten.')
})

test('removes quoted lines and keeps the answers between them', () => {
  expect(withoutQuotedEmails('> When is the visit?\r\nOn Monday.\r\n >> Who comes?\r\nTom.')).toBe('On Monday.\nTom.')
})

test.each([
  'On Monday we can meet.\nPlease confirm the 3 points below:\n- fence',
  'On 3 May she wrote a list of 5 points:\n- fence',
  'Am 3. Mai schrieb er uns folgendes:\n- Zaun',
  'From: the gate\nTo: the road',
  'We need the fence ______ metres',
])('keeps text that only looks a little like a header: %s', (text) => {
  expect(withoutQuotedEmails(text)).toBe(text)
})

test('leaves nothing of an email that only repeats an earlier one', () => {
  expect(withoutQuotedEmails('\n> When is the visit?\n')).toBe('')
})

test.each(['On 2 Nov 9:00\n', '-', '_', ' ', '\n', '> a\n', 'From: a\n', 'Am 1:00 schrieb '])(
  'reads a very long email made of "%s" without delay',
  (piece) => {
    const start = performance.now()
    withoutQuotedEmails(piece.repeat(50_000))
    expect(performance.now() - start).toBeLessThan(1000)
  },
)
