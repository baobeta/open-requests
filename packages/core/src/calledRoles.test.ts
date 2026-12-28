import { describe, expect, test } from 'vite-plus/test'
import { findCalledClients, findCalledColleagues } from './calledRoles.ts'

describe('words that call somebody our client', () => {
  test.each([
    ["Our client's credit committee meets on 2 December", 'Our client'],
    ['My client needs the extract.', 'My client'],
    ['The client is waiting for it.', 'The client'],
    ['We need it for our new banking client.', 'our new banking client'],
    ['Unser Kunde braucht den Auszug.', 'Unser Kunde'],
    ['Der Ausschuss unserer Kundin tagt bald.', 'unserer Kundin'],
    ['Wir haben das vom Auftraggeber gehört.', 'vom Auftraggeber'],
    ['Notre cliente attend cet extrait.', 'Notre cliente'],
    ['C’est une demande du client.', 'du client'],
    ['Nuestro cliente necesita el extracto.', 'Nuestro cliente'],
    ['El comité del cliente lo necesita.', 'del cliente'],
    ['Onze klant heeft het uittreksel nodig.', 'Onze klant'],
    ['Het is voor de opdrachtgever.', 'de opdrachtgever'],
    ['Nasz klient potrzebuje tego dokumentu.', 'Nasz klient'],
    ['To jest dla naszej klientki.', 'naszej klientki'],
    ['Dzień dobry, klient czeka na ten dokument.', 'klient'],
    ['Unser Bankkunde wartet auf den Auszug.', 'Unser Bankkunde'],
    ['Der Auszug ist für unseren Großkunden.', 'unseren Großkunden'],
    ['Onze bankklant wacht.', 'Onze bankklant'],
  ])('finds them in "%s"', (text, words) => {
    expect(findCalledClients(text)).toEqual([words])
  })

  test.each([
    'The bank needs the extract. Your client can call us.',
    'We sent our letter to your client.',
    'We answer every client.',
    'Die Urkunde liegt bei Ihrem Kunden, und wir haben eine Sekunde Zeit.',
    'Unsere Urkunde liegt vor, und unsere Planer erkunden die Lage.',
    'Votre client peut nous appeler.',
    'Su cliente puede llamarnos.',
    'Uw klant kan ons bellen.',
    'Dzień dobry, Państwa klient może do nas zadzwonić.',
    'Please write to sanne@client-h.example.',
  ])('finds none in "%s"', (text) => {
    expect(findCalledClients(text)).toEqual([])
  })
})

describe('words that call somebody our colleague', () => {
  test.each([
    [
      'We are waiting for the pipe layout for Heat Pump H from our pipe planning colleague.',
      'our pipe planning colleague',
    ],
    ['My colleague draws it.', 'My colleague'],
    ['Our Heat Pump H pipe planning colleague draws it.', 'Our Heat Pump H pipe planning colleague'],
    ['Our land register and notary colleague Clara prepares it.', 'Our land register and notary colleague'],
    ['Unsere Rohr- und Tiefbau Kollegin zeichnet den Plan.', 'Unsere Rohr- und Tiefbau Kollegin'],
    ['We have asked one of our colleagues.', 'our colleagues'],
    ['A colleague of ours draws it.', 'colleague of ours'],
    ['Unsere Kollegin zeichnet den Plan.', 'Unsere Kollegin'],
    ['Wir warten auf unseren Rohrplanungskollegen.', 'unseren Rohrplanungskollegen'],
    ['Notre collègue dessine le plan.', 'Notre collègue'],
    ['Nuestra compañera dibuja el plano.', 'Nuestra compañera'],
    ['Un compañero nuestro dibuja el plano.', 'compañero nuestro'],
    ['Onze collega tekent het plan.', 'Onze collega'],
    ['Een van onze collega’s tekent het plan.', "onze collega's"],
    ['Nasza koleżanka rysuje ten plan.', 'Nasza koleżanka'],
    ['Czekamy na plan od naszego kolegi.', 'naszego kolegi'],
  ])('finds them in "%s"', (text, words) => {
    expect(findCalledColleagues(text)).toEqual([words])
  })

  test.each([
    'Dear colleagues, thank you for your message.',
    'Liebe Kolleginnen und Kollegen, vielen Dank.',
    'Chers collègues, merci.',
    'Estimados colegas, gracias.',
    'Beste collega’s, dank u wel.',
    'Drodzy koledzy, dziękujemy.',
    'We sent our plan to your colleague.',
    'Unsere Frage liegt bei Ihrer Kollegin.',
    'Please forward our question to a colleague.',
    'Our question went to Eva Keller and another colleague.',
    'Thank you for our call and your colleague’s answer.',
    'Our regards go out and Anna’s colleague has the plan.',
    'Our project manager asked another colleague.',
  ])('finds none in "%s"', (text) => {
    expect(findCalledColleagues(text)).toEqual([])
  })
})

test('shows the same words only once', () => {
  expect(findCalledClients('Our client asks. Again, our client asks.')).toEqual(['Our client'])
})

test('reads 100,000 characters without delay', () => {
  const start = performance.now()
  findCalledClients('our new '.repeat(12_500))
  findCalledColleagues('unser'.repeat(20_000))
  expect(performance.now() - start).toBeLessThan(1000)
})
