import { describe, expect, test } from 'vite-plus/test'
import { findUnknownFacts } from './numbers.ts'

const unknownIn = (message: string, ...sources: string[]): string[] =>
  findUnknownFacts(message, sources).map(({ written }) => written)

describe('a number in words that the source has', () => {
  test.each([
    ['in dreizehn Wochen', '13 weeks'],
    ['in fünfundzwanzig Tagen', '25 days'],
    ['zweihundert Euro', '200 euros'],
    ['fünfzehntausend Euro', '15,000 euros'],
    ['zweitausendfünfhundert Euro', '2,500 euros'],
    ['hundertfünf Meter', '105 m'],
    ['drei Millionen zweihunderttausend Euro', '3,200,000 euros'],
    ['zwei Mio. Euro', '2,000,000 euros'],
    ['dans trois semaines', '3 weeks'],
    ['dans vingt et un jours', '21 days'],
    ['soixante-dix-sept mètres', '77 m'],
    ['quatre-vingts mètres', '80 m'],
    ['quatre-vingt-dix-neuf mètres', '99 m'],
    ['deux cent quatre-vingt-cinq euros', '285 euros'],
    ['quinze mille euros', '15000 euros'],
    ['une douzaine de camions', '12 trucks'],
    ['en veintitrés días', '23 days'],
    ['treinta y cinco días', '35 days'],
    ['doscientos cincuenta euros', '250 euros'],
    ['dos mil millones de euros', '2,000,000,000 euros'],
    ['a las once', '11 hours'],
    ['over eenentwintig dagen', '21 days'],
    ['tweeëndertig weken', '32 weeks'],
    ['vijftienhonderd euro', '1500 euros'],
    ['driehonderdvijftig euro', '350 euros'],
    ['za dwadzieścia pięć dni', '25 days'],
    ['w ciągu trzech tygodni', '3 weeks'],
    ['dwieście pięćdziesiąt tysięcy złotych', '250,000 PLN'],
    ['two hundred and fifty euros', '250 euros'],
    ['twenty-one days', '21 days'],
    ['one hundred trucks', '100 trucks'],
    ['two dozen trucks', '24 trucks'],
    ['in one week', 'eine Woche dauert es: in einer Woche'],
    ['dans une semaine', 'within 1 week'],
  ])('%s is in "%s"', (message, source) => {
    expect(unknownIn(message, source)).toEqual([])
  })
})

describe('an invented number in words', () => {
  test.each([
    ['in dreizehn Wochen', 'dreizehn Wochen'],
    ['in fünfundzwanzig Tagen', 'fünfundzwanzig'],
    ['Es kostet zweihundert Euro', 'zweihundert'],
    ['Es kostet fünfzehntausend Euro', 'fünfzehntausend'],
    ['Le transformateur sera livré dans trois semaines.', 'trois'],
    ['Livraison dans douze semaines.', 'douze'],
    ['Livraison dans neuf semaines.', 'neuf'],
    ['Livraison dans sept semaines.', 'sept'],
    ['Cela coûte cent euros.', 'cent'],
    ['Se entrega en once semanas.', 'once'],
    ['El precio es mil euros.', 'mil'],
    ['We leveren over dertien weken.', 'dertien'],
    ['Dostawa za cztery tygodnie.', 'cztery'],
    ['The delivery takes ten weeks.', 'ten'],
    ['We will send it in one week.', 'one week'],
    ['You get it within a month.', 'a month'],
    ['We expect a dozen trucks.', 'dozen'],
    ['Sie bekommen es in einer Woche.', 'einer Woche'],
    ['Vous le recevrez dans un mois.', 'un mois'],
    ['Lo recibirá en una semana.', 'una semana'],
    ['U krijgt het binnen een week.', 'een week'],
    ['Otrzyma Pan to za tydzień.', 'tydzień'],
  ])('%s', (message, written) => {
    const [unknown] = unknownIn(message, 'The file says that no date and no price was named.')
    expect(written).toContain(unknown)
  })
})

describe('a month, a weekday or a period that the source has', () => {
  test.each([
    ['en mars 2027', '23 March 2027'],
    ['im Februar', 'en février'],
    ['in February', 'the 23.02.2027'],
    ['w marcu', 'in March'],
    ['en agosto', 'the draft of August'],
    ['in Sept 2027', 'September 2027'],
    ['the budget for 2027', 'in March 2027'],
    ['lundi prochain', 'next Monday'],
    ['on Tuesday', '23 February 2027'],
    ['Mittwochnachmittag', 'woensdag'],
    ['w piątek', 'on Friday'],
    ['el miércoles', 'on Wednesday'],
    ['Wir liefern morgen', 'We deliver tomorrow'],
    ['après-demain', 'the day after tomorrow'],
    ['la semaine prochaine', 'nächste Woche'],
    ['w przyszłym tygodniu', 'volgende week'],
    ['el mes que viene', 'next month'],
    ['diese Woche', 'this week'],
    ['the first of March', '1 March'],
    ['am ersten März', '1. März 2027'],
    ['le premier mars', '1 March'],
    ['le quinze mars', '15 March'],
    ['el quince de marzo', '15 March'],
    ['op vijftien maart', '15 March'],
    ['pierwszego marca', '1 March'],
    ['am fünften', '5 March 2027'],
    ['d’ici la fin de l’année', 'by the end of the year'],
    ['bis Monatsende', 'a fin de mes'],
    ['bis Jahresende', 'antes de fin de año'],
    ['bis Quartalsende', 'by the end of the quarter'],
    ['im ersten Quartal', 'in the first quarter'],
    ['au deuxième trimestre', 'w drugim kwartale'],
    ['en el tercer trimestre', 'in Q3 2027'],
    ['in het vierde kwartaal', 'im 4. Quartal'],
    ['heute', 'aujourd’hui'],
    ['morgenochtend', 'tomorrow'],
  ])('%s is in "%s"', (message, source) => {
    expect(unknownIn(message, source)).toEqual([])
  })
})

describe('an invented month, weekday or period', () => {
  test.each([
    ['Le transformateur sera livré en mars 2027.', 'mars 2027'],
    ['Nous le livrons lundi prochain.', 'lundi'],
    ['We will send you the drawings in March.', 'March'],
    ['We will send it in May.', 'May'],
    ['We send it by may.', 'may'],
    ['Next Monday you get it.', 'Monday'],
    ['We will send it tomorrow.', 'tomorrow'],
    ['You get it on the first of March.', 'first of March'],
    ['Sie bekommen es morgen.', 'morgen'],
    ['Morgen schicken wir die Pläne.', 'Morgen'],
    ['Sie bekommen es am Montagmorgen.', 'Montagmorgen'],
    ['Sie bekommen es bis Ende der Woche.', 'Ende der Woche'],
    ['Lo enviamos mañana.', 'mañana'],
    ['Lo enviamos la próxima semana.', 'próxima semana'],
    ['We sturen het overmorgen.', 'overmorgen'],
    ['We sturen het volgende maand.', 'volgende maand'],
    ['Wyślemy to jutro.', 'jutro'],
    ['Wyślemy to w maju.', 'maju'],
    ['Wyślemy to do maja.', 'maja'],
    ['Wyślemy to w przyszłym miesiącu.', 'przyszłym miesiącu'],
    ['Vous recevrez les plans d’ici la fin de l’année.', 'fin de l’année'],
    ['Nous le livrons au premier trimestre.', 'premier trimestre'],
    ['Vous le recevrez aujourd’hui.', 'aujourd’hui'],
    ['Sie bekommen es innerhalb eines Monats.', 'eines Monats'],
    ['Sie bekommen es binnen eines Jahres.', 'eines Jahres'],
    ['Sie bekommen es innerhalb eines Tages.', 'eines Tages'],
    ['Sie bekommen es innerhalb eines Quartals.', 'eines Quartals'],
    ['Sie bekommen es bis Monatsende.', 'Monatsende'],
    ['Sie bekommen es bis Jahresende.', 'Jahresende'],
    ['Sie bekommen es im ersten Quartal.', 'ersten Quartal'],
    ['Sie bekommen es noch heute.', 'heute'],
    ['Sie bekommen es am fünften.', 'fünften'],
    ['Am fünften bekommen Sie die Pläne.', 'fünften'],
    ['You get it in the first quarter.', 'first quarter'],
    ['You get it today.', 'today'],
    ['You get it by the fifth.', 'fifth'],
    ['You get it by month-end.', 'month-end'],
    ['Los planos llegan a finales de mes.', 'finales de mes'],
    ['Los planos llegan a fin de mes.', 'fin de mes'],
    ['Los planos llegan antes de fin de año.', 'fin de año'],
    ['Los planos llegan hoy.', 'hoy'],
    ['We sturen het morgenochtend.', 'morgenochtend'],
    ['We sturen het morgenmiddag.', 'morgenmiddag'],
    ['We sturen het vandaag.', 'vandaag'],
    ['We sturen het op de vijfde.', 'vijfde'],
    ['Wyślemy to dziś.', 'dziś'],
    ['Wyślemy to dzisiaj.', 'dzisiaj'],
    ['Wyślemy to do piątego.', 'piątego'],
    ['Wyślemy to w pierwszym kwartale.', 'pierwszym kwartale'],
  ])('%s', (message, written) => {
    expect(unknownIn(message, 'The file says that nobody named a day.')).toEqual([written])
  })

  test.each([
    ['in March 2027', 'March 2026'],
    ['in March 2027', '18 March'],
    ['in April', '18 March 2027'],
    ['on Monday', '23 February 2027'],
    ['next week', 'next month'],
    ['tomorrow', 'the day after tomorrow'],
    ['the first of March', '2 March'],
    ['am fünften', '6 March'],
    ['in the first quarter', 'in the second quarter'],
    ['bis Monatsende', 'bis Jahresende'],
    ['today', 'tomorrow'],
  ])('%s is not in "%s"', (message, source) => {
    expect(unknownIn(message, source)).toHaveLength(1)
  })
})

describe('the day of an email or a file', () => {
  const unknownOnThatDay = (message: string, text = '') =>
    findUnknownFacts(message, [], [{ text, day: '2026-11-02' }]).map(({ written }) => written)

  test('proves its whole date, also with the weekday', () => {
    expect(unknownOnThatDay('Thank you for your email of Monday, 2 November 2026')).toEqual([])
    expect(unknownOnThatDay('Danke für Ihre E-Mail von Montag, dem 2. November')).toEqual([])
  })

  test('does not prove another weekday for the date', () => {
    expect(unknownOnThatDay('your email of Tuesday, 2 November')).toEqual(['Tuesday'])
  })

  test('does not prove a delivery in that month or on that weekday', () => {
    expect(unknownOnThatDay('We deliver on Monday or in November')).toEqual(['Monday', 'November'])
  })

  test('does not prove a delivery on that day of any month', () => {
    expect(unknownOnThatDay('We deliver on the 2nd')).toEqual(['2nd'])
    expect(unknownOnThatDay('Wir liefern am zweiten')).toEqual(['zweiten'])
  })

  test.each([
    ['Mia is back on Monday, 23 November', 'out of the office until 23 November'],
    ['Mia is back on Monday, 23 November 2026', 'out of the office until 23 November'],
    ['our application of 22 October 2026', 'Our application is there since 22 October'],
    ['the board meets on Thursday, 14 January 2027', 'The board meets on 14 January'],
  ])('shows the year of a date without a year: "%s"', (message, text) => {
    expect(unknownOnThatDay(message, text)).toEqual([])
  })

  test.each([
    ['Mia is back on Tuesday, 23 November', 'out of the office until 23 November', 'Tuesday'],
    ['Mia is back on 23 November 2027', 'out of the office until 23 November', '23 November 2027'],
    ['our application of 22 October 2025', 'Our application is there since 22 October', '22 October 2025'],
    ['the board meets on 14 January 2026', 'The board meets on 14 January', '14 January 2026'],
    ['the board meets on 14 January 2026', 'The board meets on 14 January 2027', '14 January 2026'],
    ['Mia is back on Monday', 'out of the office until 23 November', 'Monday'],
  ])('does not prove another weekday or year: "%s"', (message, text, unknown) => {
    expect(unknownOnThatDay(message, text)).toEqual([unknown])
  })
})

test('says in English what is missing', () => {
  const message =
    'Livraison en mars 2027, lundi ou la semaine prochaine, dans douze jours, le premier avril. It costs 7 euros'
  expect(findUnknownFacts(message, []).map(({ meaning }) => meaning)).toEqual([
    'March 2027',
    'a Monday',
    'next week',
    'the number 12',
    '1 April',
    null,
  ])
})

describe('a normal polite sentence', () => {
  test.each([
    'Thank you for your message. You may call me if anything is unclear.',
    'May I ask which plan you mean?',
    'This may take a moment, because the grid company must answer first.',
    'One question is still open. No one has answered it yet.',
    'We march on with the second draft and will be in touch soon.',
    'Once we have the answer, we will write to you at once.',
    'Many thanks, a thousand thanks for your patience!',
    'We would like to seize this chance to thank you.',
    'Have a nice day and a good week.',
    'Guten Morgen Frau Roth, vielen Dank für Ihre Nachricht.',
    'Eins ist noch offen: Uns fehlt ein Plan, und eine Antwort steht aus.',
    'Einen schönen Tag und ein schönes Wochenende!',
    'Tausend Dank für Ihre Geduld. Wir achten auf eine schnelle Antwort.',
    'Wir haben heute Morgen mit einem Kollegen gesprochen.',
    'Bonjour Madame, un de nos collègues va vous répondre.',
    'Merci mille fois pour votre patience, et mille mercis à votre équipe.',
    'Nous attendons un plan et une réponse. Le transformateur est neuf.',
    'Je vous souhaite une bonne journée et une bonne semaine.',
    'Le plan est au dos de la page, et la réponse est sur mon bureau.',
    'Buenos días, uno de los planos no está completo.',
    'Mil gracias por su paciencia. Le escribimos por la mañana.',
    'La marca del transformador no está en el plano.',
    'Es una buena pregunta, y un compañero la responde en un momento.',
    'Goedemorgen, dank voor uw bericht. Onze klant wacht nog op een antwoord.',
    'Ten slotte vragen wij u om een plan, ten behoeve van onze aanvraag.',
    'Goede morgen, een van onze collega’s neemt contact met u op.',
    'Dzień dobry, dziękujemy za wiadomość. Ten dokument jest jeszcze w pracy.',
    'Klienci mają jedno pytanie i w ten sposób możemy je wyjaśnić.',
    'Jan Kowalski i Maja Nowak są w kontakcie z firmą. Zadzwonimy w ciągu dnia.',
    'Życzę miłego dnia i dobrego tygodnia.',
    'Option A may be cheaper. We will send the marked plan as soon as we have it.',
    'El parque eólico en el mar es un proyecto de nuestra empresa.',
    'You are one of the first clients to ask. Please see the note on the second page.',
    'Wir sprechen am zweiten Standort weiter und prüfen das am ersten Bauteil.',
    'U vindt het op de tweede pagina, en u bent de eerste.',
    'Buen fin de semana, y gracias por su mensaje.',
    'Je vous souhaite de belles fêtes de fin d’année.',
    'Wir melden uns am besten mit einem Plan bei Ihnen.',
  ])('accepts "%s"', (sentence) => {
    expect(unknownIn(sentence)).toEqual([])
  })

  test('knows a number before the word may', () => {
    expect(unknownIn('Option 2 may be cheaper', 'Option 1 or option 2')).toEqual([])
  })
})

test.each([
  ['numbers with a mark', '1.234 '.repeat(17_000)],
  ['different numbers', Array.from({ length: 17_000 }, (_, index) => index + 10_000).join(' ')],
  ['dates', '18.11. '.repeat(14_300)],
  ['number words', 'zweihundert achtzehn '.repeat(4_800)],
  ['one long word of number words', 'achtzehn'.repeat(12_500)],
  ['months and weekdays', 'lundi mars may morgen '.repeat(4_600)],
  ['spaces', `1${' '.repeat(100_000)}1`],
  ['digits', '1'.repeat(100_000)],
])('reads 100,000 characters with %s without delay', (_name, longText) => {
  const start = performance.now()
  findUnknownFacts(longText, [longText])
  expect(performance.now() - start).toBeLessThan(1000)
})
