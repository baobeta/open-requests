import { describe, expect, test } from 'vitest'
import { findClearLanguage } from './clearLanguage.ts'

const clearTexts = [
  ['english', 'Thank you for your message. We are still waiting for the plan and will write to you as soon as we have it.'],
  ['german', 'Vielen Dank für Ihre Nachricht. Wir warten noch auf den Plan und melden uns, sobald wir ihn haben.'],
  ['french', 'Merci pour votre message. Nous attendons encore le plan et nous vous écrirons dès que nous l’aurons.'],
  ['spanish', 'Gracias por su mensaje. Todavía esperamos el plano y le escribiremos en cuanto lo tengamos. Los datos están en la oferta.'],
  ['dutch', 'Dank voor uw bericht. Wij wachten nog op het plan en schrijven u zodra we het hebben.'],
  ['polish', 'Dziękujemy za wiadomość. Czekamy jeszcze na plan i napiszemy do Państwa, gdy tylko go otrzymamy.'],
] as const

test.each(clearTexts)('a normal message in %s is recognised', (language, text) => {
  expect(findClearLanguage(text)).toBe(language)
  expect(findClearLanguage(text.toUpperCase())).toBe(language)
  expect(findClearLanguage(text.normalize('NFD'))).toBe(language)
})

test.each([
  ['german', 'Guten Tag, laut dem Datenblatt der Pumpe beträgt die Leistung 480 kW. Das Blatt ersetzt das alte Blatt vom Juli, dort standen 390 kW. Die Lieferung ist für den 14. Januar geplant.'],
  ['english', 'Hello, a drawing is not what I need. Please confirm in writing that your firm pays for each day of delay after the opening of the plant on 14 January. The board meets in the town hall.'],
  ['polish', 'Dzień dobry, ostatecznie zamawiamy 4 pompy Typhon TX20, każda o mocy 90 kW. Długość rury wynosi 35 m, a jej średnica jest większa niż wcześniej. Pozdrawiam'],
])('a message in %s with many facts and few small words is recognised', (language, text) => {
  expect(findClearLanguage(text)).toBe(language)
})

describe('nothing is said about a text that is not clear', () => {
  test.each([
    ['an empty text', ''],
    ['a short thank you', 'Hello Anna, thank you.'],
    ['a short answer', 'Ja, graag. Groet, Sanne'],
    ['a list of names and numbers', 'Van der Berg, Los Alamos, Las Palmas, 480 kW, 12.500 euro, plot 47'],
    ['the same word many times', 'the the the the the the the the the the'],
    ['two languages, one after the other', `${clearTexts[0][1]} ${clearTexts[4][1]}`],
    ['a short text above a long notice in another language', 'Dag Mia, wij hebben het niet nodig, dank u.\n\nThis email is for the person who should get it. If you are not that person, please delete it.'],
  ])('%s', (_name, text) => {
    expect(findClearLanguage(text)).toBeNull()
  })

  test.each([
    ['Italian', 'Grazie per il suo messaggio. Stiamo ancora aspettando il progetto e le scriveremo non appena lo avremo. I dati sono nella nostra offerta.'],
    ['Portuguese', 'Obrigado pela sua mensagem. Ainda estamos à espera do plano e vamos escrever assim que o tivermos. Os dados estão na nossa oferta.'],
    ['Danish', 'Tak for din besked. Vi venter stadig på planen og skriver til dig, så snart vi har den. Du kan også ringe til os i dag.'],
    ['Norwegian', 'Takk for meldingen. Vi venter fortsatt på planen og skriver til deg så snart vi har den. Du kan også ringe til oss i dag.'],
    ['Swedish', 'Tack för ditt meddelande. Vi väntar fortfarande på planen och skriver till dig så snart vi har den. Du kan också ringa till oss i dag.'],
    ['Czech', 'Děkujeme za vaši zprávu. Stále čekáme na plán a napíšeme vám, jakmile ho budeme mít. Údaje jsou v nabídce, kterou jsme vám poslali.'],
    ['Hungarian', 'Köszönjük az üzenetét. Még várjuk a tervet, és írni fogunk, amint megkaptuk. Az adatok az ajánlatban vannak, és a szerződés is kész.'],
    ['Catalan', 'Gràcies pel seu missatge. Encara esperem el plànol i li escriurem quan el tinguem. Les dades són a la oferta que els vam enviar.'],
  ])('a text in %s', (_name, text) => {
    expect(findClearLanguage(text)).toBeNull()
  })
})

test('foreign names, titles and addresses do not hide the language', () => {
  const text =
    'Dear Łukasz Święcki, we have sent the plan of Zakład Główny to Mr Weiß and to Ms Muñoz. Please tell us if you still need it, or write to info@de-het-een-van.example.'
  expect(findClearLanguage(text)).toBe('english')
})
