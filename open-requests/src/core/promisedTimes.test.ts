import { describe, expect, test } from 'vitest'
import { findNamedTimes } from './promisedTimes.ts'

const names = ['Solar A', 'Julio March', 'April Jones', 'Guy Montag']
const timesIn = (text: string): string[] => findNamedTimes(text, names)

describe('a message that promises no time', () => {
  test.each([
    'I am sorry that the noise study is late.',
    'The deadline has passed, and I apologise.',
    'We have asked Eva Keller for a delivery date.',
    'We will send it to you as soon as we receive it.',
    'We are waiting for the extract and cannot give you a date yet.',
    'I am sorry that the study did not arrive on time.',
    'We cannot promise that you will have it before your meeting.',
    'Before the decision of the Road Office, we cannot confirm the route.',
    'As mentioned before, the meeting note is out of date.',
    'The extract that your committee needs is with the notary.',
    'We can also answer by phone call.',
    'It needs 168 cubic metres per day and 18 boreholes, each 140 metres deep.',
    'You may call me. One question is still open. Have a nice day!',
    'You are right, the plan of revision 5 is the 2025 version.',
    'We asked two business partners.',
    'Es tut mir leid, dass das Gutachten zu spät kommt.',
    'Die Frist ist abgelaufen, und wir bitten um Entschuldigung.',
    'Wir haben Eva Keller nach einem Liefertermin gefragt.',
    'Wir schicken es Ihnen, sobald wir es haben. Guten Morgen und einen schönen Tag!',
    'Wir können das vor Ihrer Sitzung nicht bestätigen.',
    'Wir haben Revision 3 an den Planer geschickt.',
    'Je suis désolée que l’étude soit en retard.',
    'Le délai est dépassé, et nous vous prions de nous excuser.',
    'Nous vous l’enverrons dès que nous l’aurons reçu, dans les meilleurs délais.',
    'Nous ne pouvons pas le confirmer avant votre réunion.',
    'Siento que el estudio llegue tarde.',
    'El plazo ha vencido, y le pido disculpas.',
    'Se lo enviaremos en cuanto lo tengamos.',
    'No podemos confirmarlo antes de su reunión.',
    'Het spijt me dat het onderzoek te laat is.',
    'De termijn is verstreken, en daarvoor bieden wij onze excuses aan.',
    'We sturen het u zodra we het hebben. Dank u wel voor het overleg.',
    'We kunnen het voor uw vergadering niet bevestigen.',
    'Przepraszam, że badanie się spóźnia.',
    'Termin minął i bardzo za to przepraszamy.',
    'Wyślemy to, gdy tylko to otrzymamy. Wysłaliśmy wniosek do komisji.',
    'Nie możemy tego potwierdzić przed Państwa spotkaniem.',
  ])('accepts "%s"', (text) => {
    expect(timesIn(text)).toEqual([])
  })
})

describe('a message that names a date, a month, a weekday or a period', () => {
  test.each([
    ['Your meeting is on 2 December.', '2 December'],
    ['Our application is there since 22 October.', '22 October'],
    ['The measurements ended in October.', 'October'],
    ['You get it on Friday.', 'Friday'],
    ['You get it next week.', 'next week'],
    ['We asked her today.', 'today'],
    ['You get it by the 5th.', '5th'],
    ['You get it in 2027.', '2027'],
    ['We call you at 10:30.', '10:30'],
    ['We call you at 3 pm.', '3 pm'],
    ['Sie bekommen es am 02.12.2026.', '02.12.2026'],
    ['Sie bekommen es bis Ende der Woche.', 'Ende der Woche'],
    ['Sie bekommen es am 5. per E-Mail.', '5'],
    ['Vous l’aurez lundi.', 'lundi'],
    ['Lo tendrá en diciembre.', 'diciembre'],
    ['U krijgt het morgenochtend.', 'morgenochtend'],
    ['Wyślemy to w przyszłym tygodniu.', 'przyszłym tygodniu'],
  ])('refuses "%s"', (text, time) => {
    expect(timesIn(text)).toEqual([time])
  })
})

describe('a message that names a length of time', () => {
  test.each([
    ['You get it in two weeks.', 'two weeks'],
    ['You get it within 3 days.', '3 days'],
    ['You get it within 10 working days.', '10 working days'],
    ['You get it within a month.', 'a month'],
    ['You get it in a few days.', 'few days'],
    ['You get it in the coming weeks.', 'coming weeks'],
    ['Sie bekommen es in zwei Wochen.', 'zwei Wochen'],
    ['Sie bekommen es in den nächsten Tagen.', 'nächsten Tagen'],
    ['Vous l’aurez dans trois semaines.', 'trois semaines'],
    ['Vous l’aurez dans quelques jours.', 'quelques jours'],
    ['Lo tendrá en 48 horas.', '48 horas'],
    ['Lo tendrá en unos días.', 'unos días'],
    ['U krijgt het binnen vijf werkdagen.', 'vijf werkdagen'],
    ['U krijgt het binnen enkele dagen.', 'enkele dagen'],
    ['Wyślemy to w ciągu trzech tygodni.', 'trzech tygodni'],
    ['Wyślemy to w najbliższych dniach.', 'najbliższych dniach'],
  ])('refuses "%s"', (text, time) => {
    expect(timesIn(text)).toEqual([time])
  })
})

describe('a message that promises something for an event', () => {
  test.each([
    ['We will confirm it before your meeting.', 'before your meeting'],
    ['You get it in time for the committee.', 'in time for the committee'],
    ['You get it by your deadline.', 'by your deadline'],
    ['You get it before your next credit committee meeting.', 'before your next credit committee meeting'],
    ['You get it before your board meets.', 'before your board'],
    ['You get it before you decide.', 'before you decide'],
    ['It will arrive in time.', 'in time'],
    ['We do not have it yet and will send it before your meeting.', 'before your meeting'],
    ['We have not received it, but you get it before your meeting.', 'before your meeting'],
    ['There is no doubt that you will have it before your meeting.', 'before your meeting'],
    ['We will meet your deadline.', 'meet your deadline'],
    ['We will keep your deadline.', 'keep your deadline'],
    ['Wir halten Ihre Frist ein.', 'Frist ein'],
    ['Nous respecterons votre délai.', 'respecterons votre délai'],
    ['Cumpliremos su plazo.', 'Cumpliremos su plazo'],
    ['We halen uw deadline.', 'halen uw deadline'],
    ['Dotrzymamy Państwa terminu.', 'Dotrzymamy Państwa terminu'],
    ['Vous l’aurez avant que votre comité ne se réunisse.', 'avant que votre comité'],
    ['Wir bestätigen es vor Ihrer Sitzung.', 'vor Ihrer Sitzung'],
    ['Wir bestätigen es rechtzeitig vor der Kreditausschusssitzung.', 'rechtzeitig vor der Kreditausschusssitzung'],
    ['Sie bekommen es bis zu Ihrer Frist.', 'bis zu Ihrer Frist'],
    ['Sie bekommen es, bevor Ihr Ausschuss tagt.', 'bevor Ihr Ausschuss'],
    ['Sie bekommen es fristgerecht.', 'fristgerecht'],
    ['Nous le confirmerons avant votre réunion.', 'avant votre réunion'],
    ['Vous l’aurez à temps pour le comité.', 'à temps pour le comité'],
    ['Vous l’aurez avant l’échéance.', "avant l'échéance"],
    ['Vous l’aurez d’ici votre réunion.', "d'ici votre réunion"],
    ['Lo confirmaremos antes de su reunión.', 'antes de su reunión'],
    ['Lo tendrá a tiempo para el comité.', 'a tiempo para el comité'],
    ['Lo tendrá dentro del plazo.', 'dentro del plazo'],
    ['We bevestigen het voor uw vergadering.', 'voor uw vergadering'],
    ['U krijgt het op tijd voor de commissie.', 'op tijd voor de commissie'],
    ['We hebben het nog niet en sturen het voor uw deadline.', 'voor uw deadline'],
    ['Potwierdzimy to przed Państwa spotkaniem.', 'przed Państwa spotkaniem'],
    ['Otrzymają Państwo to na czas przed komisją.', 'na czas przed komisją'],
    ['Wyślemy to do Państwa terminu.', 'do Państwa terminu'],
  ])('refuses "%s"', (text, promise) => {
    expect(timesIn(text)).toEqual([promise])
  })
})

test('shows every time of a sentence from a real draft', () => {
  expect(
    timesIn(
      'As soon as we have it, we will confirm to you whether the land is free of mortgages, before your meeting on 2 December.',
    ),
  ).toEqual(['before your meeting', '2 December'])
})

test('shows a time that is named twice only once', () => {
  expect(timesIn('You get it on Friday. Friday is certain.')).toEqual(['Friday'])
})

describe('a name that looks like a time', () => {
  test.each([
    'We are waiting for the plan from Julio March.',
    'The plan is drawn by Julio. We have asked Ms March and April for it.',
    'Wir haben Herrn Montag gefragt.',
    'Hola, hemos preguntado a Julio.',
  ])('accepts "%s"', (text) => {
    expect(timesIn(text)).toEqual([])
  })

  test.each([
    ['Julio March sends it in March.', 'March'],
    ['Guy Montag schickt es am Montag.', 'Montag'],
    ['Julio lo envía en julio.', 'julio'],
  ])('still refuses the time in "%s"', (text, time) => {
    expect(timesIn(text)).toEqual([time])
  })
})

test('reads 100,000 characters without delay', () => {
  const longTexts = ['before the '.repeat(9_000), 'vor'.repeat(33_000), 'in two weeks before '.repeat(5_000), ' '.repeat(100_000), 'before the meeting '.repeat(5_300)]
  const start = performance.now()
  longTexts.forEach(timesIn)
  expect(performance.now() - start).toBeLessThan(4000)
})
