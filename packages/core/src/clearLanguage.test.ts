import { describe, expect, test } from 'vite-plus/test'
import { findClearLanguage, findPossibleLanguages } from './clearLanguage.ts'

const clearTexts = [
  [
    'english',
    'Thank you for your message. We are still waiting for the plan and will write to you as soon as we have it.',
  ],
  ['german', 'Vielen Dank für Ihre Nachricht. Wir warten noch auf den Plan und melden uns, sobald wir ihn haben.'],
  ['french', 'Merci pour votre message. Nous attendons encore le plan et nous vous écrirons dès que nous l’aurons.'],
  [
    'spanish',
    'Gracias por su mensaje. Todavía esperamos el plano y le escribiremos en cuanto lo tengamos. Los datos están en la oferta.',
  ],
  ['dutch', 'Dank voor uw bericht. Wij wachten nog op het plan en schrijven u zodra we het hebben.'],
  ['polish', 'Dziękujemy za wiadomość. Czekamy jeszcze na plan i napiszemy do Państwa, gdy tylko go otrzymamy.'],
] as const

test.each(clearTexts)('a normal message in %s is recognised', (language, text) => {
  expect(findClearLanguage(text)).toBe(language)
  expect(findClearLanguage(text.toUpperCase())).toBe(language)
  expect(findClearLanguage(text.normalize('NFD'))).toBe(language)
})

test.each([
  [
    'german',
    'Guten Tag, laut dem Datenblatt der Pumpe beträgt die Leistung 480 kW. Das Blatt ersetzt das alte Blatt vom Juli, dort standen 390 kW. Die Lieferung ist für den 14. Januar geplant.',
  ],
  [
    'english',
    'Hello, a drawing is not what I need. Please confirm in writing that your firm pays for each day of delay after the opening of the plant on 14 January. The board meets in the town hall.',
  ],
  [
    'polish',
    'Dzień dobry, ostatecznie zamawiamy 4 pompy Typhon TX20, każda o mocy 90 kW. Długość rury wynosi 35 m, a jej średnica jest większa niż wcześniej. Pozdrawiam',
  ],
])('a message in %s with many facts and few small words is recognised', (language, text) => {
  expect(findClearLanguage(text)).toBe(language)
})

test.each([
  'Hola, Mia: para la solicitud del permiso necesitamos la superficie definitiva de la parcela. El ayuntamiento nos pide el dato con la firma del responsable. ¿Me lo puede enviar por favor? Un saludo',
  'Buenos días: estamos preparando el pedido para la obra y necesitamos confirmar la sección del cable. El proveedor habla de otro valor. ¿Nos podría decir cuál es el correcto?',
  'Hola, Carmen: la bomba tiene una potencia de 480 kW, según la hoja de datos de julio. Si necesita algo más, puede escribirme cuando quiera.',
])('a short, normal email in Spanish is recognised: %s', (text) => {
  expect(findClearLanguage(text)).toBe('spanish')
})

test.each([
  ['german', 'ß', 'Wir warten noch auf die großen Pläne der Anlage.', 'Strasse'],
  ['french', 'œ', 'Nous attendons encore le plan du nœud, merci.', 'noeud'],
  ['spanish', 'ñ', 'Hola, los planos están listos y este año empezamos.', 'anio'],
  ['polish', 'ł', 'Dziękuję, proszę o plan, tylko całość jest potrzebna.', 'calosc'],
] as const)(
  'one word with a letter of its own can make a text in %s clear: %s',
  (language, letter, text, wordWithoutLetter) => {
    const withoutLetter = text.replace(new RegExp(`\\p{L}*${letter}\\p{L}*`, 'u'), wordWithoutLetter)
    expect(findClearLanguage(text)).toBe(language)
    expect(findClearLanguage(withoutLetter)).toBeNull()
  },
)

describe('how many signs a text needs', () => {
  test('five different words of one language are enough, four are not', () => {
    expect(findClearLanguage('the yes would should which')).toBe('english')
    expect(findClearLanguage('the yes would which')).toBeNull()
  })

  test('four times as many as of the next language are enough, fewer are not', () => {
    expect(findClearLanguage('the yes would should which there them their het wij')).toBe('english')
    expect(findClearLanguage('the yes would should which there them het wij')).toBeNull()
  })

  test('four times as many as of all unknown languages are enough, fewer are not', () => {
    expect(findClearLanguage('the yes would should which there them their nella jeg')).toBe('english')
    expect(findClearLanguage('the yes would should which there them nella jeg')).toBeNull()
  })
})

describe('the languages in which a text may be written', () => {
  test('three signs are enough, two are not', () => {
    expect(findPossibleLanguages('Kun je me het vermogen geven? Bedankt')).toEqual(['dutch'])
    expect(findPossibleLanguages('Het vermogen? Bedankt')).toEqual([])
  })

  test('the English word "I" is no sign of Polish', () => {
    expect(findPossibleLanguages('Hello Mia, I would like to have the plan. Can I get it this week?')).toEqual([
      'english',
    ])
  })

  test('every language with a sign is possible, the strongest first', () => {
    const notice = 'This message is confidential. If you are not the person who should get it, please delete it.'
    expect(findPossibleLanguages(`Hallo Mia,\nwelcher Querschnitt ist geplant?\n\n${notice}`)).toEqual([
      'english',
      'german',
    ])
  })

  test.each([
    ['Italian', 'Buongiorno, il progetto è pronto su carta, ma lo schema del cavo non è nella cartella. Grazie'],
    ['Portuguese', 'Bom dia, para esta obra o cabo está disponível desde julho? O cliente pede o valor este mês.'],
    ['Danish', 'Hej Mia, kan vi få en ny pris over kablet? Der er nok tid til det, og de beder om et tal.'],
    ['Catalan', 'Hola Mia, el plànol del cable encara no és a la carpeta. El client el demana i hi ha pressa. Gràcies'],
    ['Croatian', 'Dobar dan, trebamo nacrt kabela za ponudu do petka. Klijent čeka na njega od srpnja. Hvala'],
    [
      'Slovenian',
      'Dober dan, ali je načrt pripravljen? Čakamo na njega od julija, stranka pa ga potrebuje do petka za ponudbo.',
    ],
  ])('nothing is said about a text in %s', (_name, text) => {
    expect(findPossibleLanguages(text)).toEqual([])
  })
})

describe('nothing is said about a text that is not clear', () => {
  test.each([
    ['an empty text', ''],
    ['a short thank you', 'Hello Anna, thank you.'],
    ['a short answer', 'Ja, graag. Groet, Sanne'],
    ['a list of names and numbers', 'Van der Berg, Los Alamos, Las Palmas, 480 kW, 12.500 euro, plot 47'],
    ['the same word many times', 'the the the the the the the the the the'],
    ['two languages, one after the other', `${clearTexts[0][1]} ${clearTexts[4][1]}`],
    [
      'a short text above a long notice in another language',
      'Dag Mia, wij hebben het niet nodig, dank u.\n\nThis email is for the person who should get it. If you are not that person, please delete it.',
    ],
  ])('%s', (_name, text) => {
    expect(findClearLanguage(text)).toBeNull()
  })

  test.each([
    [
      'Italian',
      'Grazie per il suo messaggio. Stiamo ancora aspettando il progetto e le scriveremo non appena lo avremo. I dati sono nella nostra offerta.',
    ],
    [
      'Portuguese',
      'Obrigado pela sua mensagem. Ainda estamos à espera do plano e vamos escrever assim que o tivermos. Os dados estão na nossa oferta.',
    ],
    [
      'Danish',
      'Tak for din besked. Vi venter stadig på planen og skriver til dig, så snart vi har den. Du kan også ringe til os i dag.',
    ],
    [
      'Norwegian',
      'Takk for meldingen. Vi venter fortsatt på planen og skriver til deg så snart vi har den. Du kan også ringe til oss i dag.',
    ],
    [
      'Swedish',
      'Tack för ditt meddelande. Vi väntar fortfarande på planen och skriver till dig så snart vi har den. Du kan också ringa till oss i dag.',
    ],
    [
      'Czech',
      'Děkujeme za vaši zprávu. Stále čekáme na plán a napíšeme vám, jakmile ho budeme mít. Údaje jsou v nabídce, kterou jsme vám poslali.',
    ],
    [
      'Hungarian',
      'Köszönjük az üzenetét. Még várjuk a tervet, és írni fogunk, amint megkaptuk. Az adatok az ajánlatban vannak, és a szerződés is kész.',
    ],
    [
      'Portuguese with many words that Spanish has too',
      'Bom dia, para esta obra o cabo tem uma secção de 240 mm2, como está no plano desde julho. Por favor, diga se ainda falta algum dado antes de terça.',
    ],
    [
      'Catalan with many words that Spanish has too',
      'Bon dia, el cable té una secció de 240 mm2, com està al plànol des del juliol. Els planos són a la carpeta, per si es necessita una còpia desde el lloc. Gràcies pel seu correu i fins aviat.',
    ],
    [
      'Catalan',
      'Gràcies pel seu missatge. Encara esperem el plànol i li escriurem quan el tinguem. Les dades són a la oferta que els vam enviar.',
    ],
  ])('a text in %s', (_name, text) => {
    expect(findClearLanguage(text)).toBeNull()
  })
})

test('foreign names, titles and addresses do not hide the language', () => {
  const text =
    'Dear Łukasz Święcki, we have sent the plan of Zakład Główny to Mr Weiß and to Ms Muñoz. Please tell us if you still need it, or write to info@de-het-een-van.example.'
  expect(findClearLanguage(text)).toBe('english')
})
