import { describe, expect, test } from 'vite-plus/test'
import { findNamedTimes } from './promisedTimes.ts'

const names = ['Solar A', 'Julio March', 'April Jones', 'Guy Montag', 'AUGUST MEIER']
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

describe('a message that names a date or a week in figures', () => {
  test.each([
    ['Vous aurez l’extrait le 02/12/2026.', '02/12/2026'],
    ['Tendrá el extracto el 2/12.', '2/12'],
    ['U krijgt het uittreksel uiterlijk 02-12-2026.', '02-12-2026'],
    ['You will have the extract by 2/12/2026.', '2/12/2026'],
    ['You will have the extract by 2-12-26.', '2-12-26'],
    ['Sie bekommen den Auszug in KW 49.', 'KW 49'],
    ['You will have the extract in week 49.', 'week 49'],
    ['Vous aurez l’extrait en semaine 49.', 'semaine 49'],
    ['Sie bekommen den Auszug in der 49. Woche.', '49. Woche'],
  ])('refuses "%s"', (text, time) => {
    expect(timesIn(text)).toEqual([time])
  })

  test.each([
    'It covers 2/3 of the land and 3-4 boreholes on plot 47/2.',
    'By 2/3 of the votes it was approved.',
    'The number of the plan is 40-20-30.',
    'It needs 200 cubic metres per week 18 times.',
  ])('accepts "%s"', (text) => {
    expect(timesIn(text)).toEqual([])
  })
})

describe('a message that names a short month or a time without a number', () => {
  test.each([
    ['You will have it in Dec.', 'in Dec'],
    ['You will have it by Dec.', 'by Dec'],
    ['You will have it mid Jan.', 'mid Jan'],
    ['We expect it in Sept.', 'in Sept'],
    ['Sie bekommen ihn im Dez.', 'im Dez'],
    ['You will have it within the week.', 'within the week'],
    ['We will send it by the end of the day.', 'end of the day'],
    ['We will send it by EOD.', 'EOD'],
    ['You get it in days.', 'in days'],
    ['You will have it in 2 wks.', '2 wks'],
    ['Sie bekommen ihn im Laufe der Woche.', 'im Laufe der Woche'],
    ['Sie bekommen ihn Mitte der Woche.', 'Mitte der Woche'],
    ['Vous l’aurez dans la semaine.', 'dans la semaine'],
    ['Vous l’aurez dans la journée.', 'dans la journée'],
    ['U krijgt het in de loop van de week.', 'in de loop van de week'],
  ])('refuses "%s"', (text, time) => {
    expect(timesIn(text)).toEqual([time])
  })

  test.each([
    'The noise is higher during the day.',
    'We asked Jan Berg.',
    'Il y a sept boreholes en sept lignes.',
    'El parque está en mar abierto.',
  ])('accepts "%s"', (text) => {
    expect(timesIn(text)).toEqual([])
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

describe('a promise to have something for or at an event', () => {
  test.each([
    ['You get it for your meeting.', 'for your meeting'],
    ['You will have the answer for your next meeting.', 'for your next meeting'],
    ['For your next meeting you will have the answer.', 'For your next meeting'],
    ['You can count on having the extract at your next meeting.', 'at your next meeting'],
    ['We will send you the extract on the day of your meeting.', 'the day of your meeting'],
    ['You will have it in due time for your meeting.', 'in due time for your meeting'],
    ['You will have it by your committee.', 'by your committee'],
    ['You will have it by the next credit committee.', 'by the next credit committee'],
    ['We will make sure that you have it for your committee.', 'for your committee'],
    ['We will make sure your committee has it when it meets.', 'when it meets'],
    ['We guarantee that you will not miss your deadline.', 'not miss your deadline'],
    ['Sie bekommen den Auszug zu Ihrer Sitzung.', 'zu Ihrer Sitzung'],
    ['Sie bekommen den Auszug zur nächsten Sitzung.', 'zur nächsten Sitzung'],
    ['Wir schicken Ihnen den Auszug für Ihre Sitzung.', 'für Ihre Sitzung'],
    ['Vous aurez l’extrait pour votre réunion.', 'pour votre réunion'],
    ['Vous aurez l’extrait au plus tard le jour de votre comité.', 'le jour de votre comité'],
    ['Vous aurez l’extrait à votre prochaine réunion.', 'à votre prochaine réunion'],
    ['Tendrá el extracto para su reunión.', 'para su reunión'],
    ['Tendrá el extracto como muy tarde el día de la reunión.', 'el día de la reunión'],
    ['U krijgt het uittreksel bij uw volgende vergadering.', 'bij uw volgende vergadering'],
    ['Otrzymają Państwo wyciąg na Państwa posiedzenie.', 'na Państwa posiedzenie'],
  ])('refuses "%s"', (text, promise) => {
    expect(timesIn(text)).toEqual([promise])
  })

  test.each([
    'We know how important this is for your deadline.',
    'It is urgent for your credit committee.',
    'We cannot promise that you will have it for your meeting.',
    'We have asked Eva Keller for the extract for your committee.',
    'We will write to you as soon as we have the answer for your committee.',
    'We will ask the notary for the delivery date.',
    'We will wait for the decision of the council.',
    'The plan was approved by the council.',
    'Ihre Frage zur Frist haben wir weitergegeben.',
    'Zum Liefertermin werden wir Ihnen schreiben.',
    'Vous avez une question pour votre comité, et nous avons demandé la réponse.',
    'Hemos preguntado por el extracto para su reunión.',
    'We begrijpen hoe belangrijk dit is voor uw vergadering.',
    'Hasta la fecha seguimos esperando el extracto.',
  ])('accepts "%s"', (text) => {
    expect(timesIn(text)).toEqual([])
  })
})

describe('a promise for an event with a negation that belongs to something else', () => {
  test.each([
    ['The extract that we do not have yet will reach you before your meeting.', 'before your meeting'],
    ['The extract we cannot send by email reaches you before your meeting.', 'before your meeting'],
    ['We will send it not later than your meeting.', 'not later than your meeting'],
    ['We will not fail to send it before your meeting.', 'before your meeting'],
    ['We have never failed to send an extract before a meeting.', 'before a meeting'],
    ['We do not see any problem in sending it before your meeting.', 'before your meeting'],
    ['We will not have any problem sending it before your meeting.', 'before your meeting'],
    ['You will not have to wait until your meeting.', 'until your meeting'],
    ['We cannot wait to send it before your meeting.', 'before your meeting'],
    ['We cannot confirm the answer that you will have before your meeting.', 'before your meeting'],
    ['We will send it before your meeting as you cannot decide without it.', 'before your meeting'],
    [
      'We will confirm whether or not the land is free of mortgages before your next meeting.',
      'before your next meeting',
    ],
    ['We will confirm whether the land is free or not before your meeting.', 'before your meeting'],
    ['We will confirm that there are no mortgages before your meeting.', 'before your meeting'],
    ['We will confirm if there are no open mortgages by your deadline.', 'by your deadline'],
    ['Since we have not received the extract yet we will confirm it before your meeting.', 'before your meeting'],
    ['Your application will not be delayed as we will send the value in time.', 'in time'],
    ['Wir schicken den Auszug nicht später als vor Ihrer Sitzung.', 'vor Ihrer Sitzung'],
    ['Wir haben keinen Zweifel, dass Sie den Auszug vor Ihrer Sitzung bekommen.', 'vor Ihrer Sitzung'],
    ['Nous ne manquerons pas de vous envoyer l’extrait avant votre réunion.', 'avant votre réunion'],
    ['Nous ne doutons pas que vous aurez l’extrait avant votre réunion.', 'avant votre réunion'],
    ['L’extrait que nous n’avons pas encore reçu vous parviendra avant votre réunion.', 'avant votre réunion'],
    ['Nous vous confirmerons avant votre réunion qu’il n’y a pas d’hypothèque.', 'avant votre réunion'],
    ['Nous vous confirmerons s’il n’y en a pas avant votre réunion.', 'avant votre réunion'],
    ['No tenemos duda de que recibirá el extracto antes de su reunión.', 'antes de su reunión'],
    ['El extracto que aún no tenemos le llegará antes de su reunión.', 'antes de su reunión'],
    ['Le confirmaremos antes de su reunión que no hay hipotecas.', 'antes de su reunión'],
    ['We zien geen probleem om het voor uw vergadering te sturen.', 'voor uw vergadering'],
    ['Het uittreksel dat we nog niet hebben krijgt u voor uw vergadering.', 'voor uw vergadering'],
    ['We bevestigen voor uw vergadering dat er geen hypotheken zijn.', 'voor uw vergadering'],
    ['Wyciąg wyślemy nie później niż przed Państwa posiedzeniem.', 'przed Państwa posiedzeniem'],
    ['Nie mamy wątpliwości, że otrzymają Państwo wyciąg przed posiedzeniem.', 'przed posiedzeniem'],
  ])('refuses "%s"', (text, promise) => {
    expect(timesIn(text)).toEqual([promise])
  })
})

describe('a message that says that no promise is possible', () => {
  test.each([
    'We cannot say yet if the extract will arrive before your meeting.',
    'We will not be able to confirm it before your meeting.',
    'We will not have the answer before your meeting.',
    'We do not know if you will have it before your meeting.',
    'Before your meeting we cannot confirm anything.',
    'I apologise that the study is not ready by the deadline.',
    'We apologise that we were unable to send the study on time.',
    'We regret that we failed to send it in time.',
    'We are sorry that the study has not reached you before the deadline.',
    'Wir können nicht versprechen, dass Sie den Auszug vor Ihrer Sitzung bekommen.',
    'Vor Ihrer Sitzung können wir das leider nicht bestätigen.',
    'Wir können Ihnen vor Ihrer Sitzung keine Antwort geben.',
    'Es tut mir leid, dass das Gutachten nicht rechtzeitig angekommen ist.',
    'Nous ne pouvons pas vous promettre que vous aurez l’extrait avant votre réunion.',
    'Nous n’avons pas pu envoyer l’étude à temps.',
    'Je suis désolée que l’étude ne soit pas arrivée à temps.',
    'No podemos prometer que lo tenga antes de su reunión.',
    'Siento que el estudio no haya llegado a tiempo.',
    'We kunnen niet beloven dat u het voor uw vergadering krijgt.',
    'Het spijt me dat het onderzoek niet op tijd is aangekomen.',
    'Nie możemy obiecać, że otrzymają Państwo wyciąg przed posiedzeniem.',
    'Przepraszam, że badanie nie dotarło na czas.',
  ])('accepts "%s"', (text) => {
    expect(timesIn(text)).toEqual([])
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
    'Wir warten auf Montags Antwort.',
    'APRIL will answer.',
    'August will answer.',
    'The plan was sent by April.',
  ])('accepts "%s"', (text) => {
    expect(timesIn(text)).toEqual([])
  })

  test.each([
    ['Julio March sends it in March.', 'March'],
    ['Guy Montag schickt es am Montag.', 'Montag'],
    ['Julio lo envía en julio.', 'julio'],
    ['You will have it by April.', 'April'],
    ['You will have it at the end of April.', 'April'],
    ['You will have it this April.', 'April'],
    ['Lo tendrá a finales de julio.', 'julio'],
    ['Sie bekommen es diesen Montag.', 'Montag'],
  ])('still refuses the time in "%s"', (text, time) => {
    expect(timesIn(text)).toEqual([time])
  })
})

const TIMES_LONGER = 10
const MOST_TIMES_MORE_WORK = 4 * TIMES_LONGER
const TRIES = 3

const measureWork = (work: () => unknown): number => {
  const measured = Array.from({ length: TRIES }, () => {
    const start = process.threadCpuUsage()
    work()
    const { user, system } = process.threadCpuUsage(start)
    return user + system
  })
  return Math.min(...measured)
}

test.each([
  ['before the ', 900],
  ['vor', 3_300],
  ['in two weeks before ', 500],
  [' ', 10_000],
  ['before the meeting ', 530],
])('100,000 characters made of "%s" need only as much more work as they are more', (words, count) => {
  const [short, long] = [count, count * TIMES_LONGER].map((times) => measureWork(() => timesIn(words.repeat(times))))
  expect(long).toBeLessThan((short ?? 0) * MOST_TIMES_MORE_WORK)
})
