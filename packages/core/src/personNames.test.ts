import { expect, test } from 'vite-plus/test'
import { findMentionsOf, findPeopleWithAddress, isNamedIn } from './personNames.ts'

const vera = { name: 'Vera Holt', address: 'vera@bank.example' }
const jan = { name: 'Jan Holt', address: 'jan@bank.example' }
const sanne = { name: 'Sanne de Wit', address: 'sanne@lake.example' }
const price = { name: 'Mark Price', address: 'mark@offers.example' }
const march = { name: 'Julio March', address: 'julio@plans.example' }
const dispatch = { name: 'Dispatch', address: 'dispatch@crane.example' }
const desk = { name: 'Grid Desk', address: 'desk@grid.example' }
const lucia = { name: 'Dr. Lucía Ferrán', address: 'lucia@gas.example' }
const turned = { name: 'Holt, Vera', address: 'vera@bank.example' }

test.each([
  ['the whole name', 'Please send it to Vera Holt.', vera],
  ['the last name after a title', 'Please answer Ms Holt directly.', vera],
  ['the last name after a German title', 'Bitte antworten Sie Frau Holt direkt.', vera],
  ['the first name after "to"', 'Please send it to Vera.', vera],
  ['the first name at the end of a line', 'Please send it to Vera\nThanks', vera],
  ['the first name after "an"', 'Bitte schicken Sie es direkt an Vera.', vera],
  ['the first name after "à"', "Merci de l'envoyer à Vera.", vera],
  ['the first name after "colleague"', 'My colleague Vera needs it.', vera],
  ['a last name with a small word', 'Graag naar mevrouw De Wit sturen.', sanne],
  ['a name without its accents and title', 'Please send it to Lucia Ferran.', lucia],
  ['a name that the address book turns around', 'Please send it to Vera Holt.', turned],
  ['the first name above a closing line', 'Please send it to Vera\nBest regards\nAnna', vera],
  ['the first name above an empty line', 'Please send it to Vera\n\nAnna', vera],
  ['the first name after a Spanish verb', 'Por favor, envíelo a Vera.', vera],
  ['the first name after a Spanish verb at the start', 'Responda a Vera, por favor.', vera],
  ['the first name after the Spanish word for answer', 'Por favor, envíe la respuesta a Vera.', vera],
  ['the first name after "a" without its French accent', 'Merci de repondre a Vera.', vera],
  ['the first name after "aan"', 'Stuur het antwoord aan Vera.', vera],
  ['the first name after "naar"', 'Graag naar Vera sturen.', vera],
  ['the first name after "do"', 'Proszę wysłać do Vera.', vera],
  ['the first name before another person', 'Por favor, envíelo a Vera y a Juan.', vera],
  ['the whole name before a German noun', 'Bitte Vera Holt Bescheid geben.', vera],
  ['the whole name of a person with a title in the contacts', 'Bitte an Lucía Ferrán senden.', lucia],
])('finds %s', (_name, words, person) => {
  expect(isNamedIn(words, person, [])).toBe(true)
})

test.each([
  ['nobody', 'Please send it as soon as you can.', vera],
  ['another person with the same first name', 'Please send it to Vera Lind.', vera],
  ['a longer word', 'Please send it to Veranda.', vera],
  ['a last name that is an ordinary word', 'Please send me the price today.', price],
  [
    'a last name that is an ordinary word with a capital letter',
    'Price is what we need. The Price must be final.',
    price,
  ],
  ['a first name that is an ordinary word', 'Mark the plot on the plan, please.', price],
  ['a last name that is a month', 'We need it from January to March.', march],
  ['a one-word name that is an ordinary word', 'Please tell me the day of dispatch. Dispatch takes a week.', dispatch],
  ['a name of two ordinary words', 'Our grid desk is new.', desk],
  ['the first word of an office', 'We need the line to Grid B.', desk],
  ['the first word of an office after "a"', 'Do we need a Grid connection?', desk],
  ['another person with a small word in the last name', 'Please send it to Vera van Dam.', vera],
  ['another person with a small German word', 'Bitte an Vera von Berg senden.', vera],
  ['another person whose last name stands in the next line', 'Please send it to Vera\nWeber.', vera],
  ['another person behind a hard space', 'Please send it to Vera\u00a0Weber.', vera],
  ['another person with a double name', 'Please ask Ms Holt-Berger.', vera],
  ['another person whose whole name stands earlier', 'My colleague is Vera Weber. Please send it to Vera.', vera],
  ['another person with the same last name', 'My colleague is Nils Holt. Please answer Mr Holt.', vera],
  ['a colleague of the person', "Please send it to Vera Holt's clerk.", vera],
  ['a company with the same name', 'Please send it to Holt & Partners.', vera],
  ['a company with the same first word', 'Please send it to Vera & Partners.', vera],
  ['a place with the same name', 'How long is the cable from the farm to Holt?', vera],
  ['a German place with the same name', 'Wie lang ist das Kabel bis an Holt?', vera],
])('does not take %s for the person', (_name, words, person) => {
  expect(isNamedIn(words, person, [])).toBe(false)
})

test('a last name that two people share names neither of them', () => {
  expect(isNamedIn('Please answer Ms Holt directly.', vera, [jan])).toBe(false)
  expect(isNamedIn('Please answer Vera Holt directly.', vera, [jan])).toBe(true)
  expect(isNamedIn('Please answer Ms Holt directly.', vera, [turned])).toBe(true)
})

test('a whole name with two addresses names neither of them', () => {
  expect(isNamedIn('Please send it to Vera Holt.', vera, [{ ...vera, address: 'holt@home.example' }])).toBe(false)
})

test('a name inside a longer known name is not the shorter one', () => {
  const longer = { name: 'Anna Vera Holt', address: 'anna@bank.example' }
  expect(isNamedIn('Please send it to Anna Vera Holt.', vera, [longer])).toBe(false)
})

test.each([
  ['Vera Holt', 'Vera Holt (Client B)'],
  ['Vera Holt', 'Vera Holt | Client B'],
  ['Vera Holt', 'Holt, Vera (Client B)'],
  ['Vera Holt', 'Vera K. Holt'],
  ['Vera K. Holt', 'Vera Holt'],
  ['Vera Holt', 'vera holt'],
  ['Hélène Lefèvre', 'Hélène LEFÈVRE'],
  ['Hélène Lefèvre', 'LEFÈVRE Hélène'],
  ['Hélène LEFÈVRE', 'Hélène Lefèvre'],
  ['Mme LEFEVRE', 'Hélène Lefèvre'],
  ['María García', 'María José García López'],
  ['María José', 'María José García López'],
  ['la Sra. García', 'María José García López'],
  ['Mary O’Neil', "Mary O'Neil"],
  ['Juergen Mueller', 'Jürgen Müller'],
  ['Jürgen Müller', 'Juergen Mueller'],
  ['Jurgen Muller', 'Jürgen Müller'],
  ['Herrn Strauß', 'Jan Strauss'],
  ['Jan De Wit', 'Jan de Wit'],
  ['IT Support', 'IT Support'],
])('"%s" means the person whom the address book calls "%s"', (written, name) => {
  expect(isNamedIn(`Please send it to ${written}.`, { name, address: 'x@bank.example' }, [])).toBe(true)
})

test('a short form that fits two people names neither of them', () => {
  const long = { name: 'María José García López', address: 'maria@bank.example' }
  const short = { name: 'María García', address: 'garcia@bank.example' }
  expect(isNamedIn('Por favor, envíelo a María García.', long, [short])).toBe(false)
  expect(isNamedIn('Por favor, envíelo a María García Pérez.', long, [])).toBe(false)
})

test('a name that is only a title and a last name needs the title', () => {
  const holt = { name: 'Ms Holt', address: 'vera@bank.example' }
  expect(isNamedIn('Please answer Ms Holt.', holt, [])).toBe(true)
  expect(isNamedIn('How long is the cable to Holt?', holt, [])).toBe(false)
})

test.each([
  ['many letters', 'a'.repeat(50_000)],
  ['many spaces', `to${' '.repeat(50_000)}`],
  ['many names', 'Please send it to Vera Holt and Vera Lind.\n'.repeat(2_000)],
])('reads a very long text with %s without delay', (_name, text) => {
  const start = performance.now()
  isNamedIn(text, vera, [jan])
  findPeopleWithAddress(text)
  expect(performance.now() - start).toBeLessThan(1000)
})

test.each([
  ['my clerk Nils Weber, nils@notary.example, does it', 'Nils Weber'],
  ['meine Kollegin Vera Holt (nils@notary.example)', 'Vera Holt'],
  ['From: Sanne de Wit <nils@notary.example>', 'Sanne de Wit'],
])('reads the person before an address: %s', (text, name) => {
  expect(findPeopleWithAddress(text)).toMatchObject([{ person: { name, address: 'nils@notary.example' } }])
})

test('does not join an address with a name that stands somewhere else', () => {
  expect(findPeopleWithAddress('Nils Weber knows it. Or write to nils@notary.example')).toEqual([])
})

test.each(['By Monday', 'Am Montag', 'Until Friday', 'Vor Dezember', 'El Lunes', 'Op Maandag'])(
  'does not take "%s" before an address for a person',
  (words) => {
    expect(findPeopleWithAddress(`${words}: nils@notary.example`)).toEqual([])
  },
)

test.each([
  ['the first name anywhere', 'Send it to Tom instead of Vera.', vera, true],
  ['the whole name', 'Vera Holt is away.', vera, true],
  ['the last name after a title', 'Ms Holt is away.', vera, true],
  ['the title and last name of the address book', 'Ms Holt is away.', { ...vera, name: 'Ms Holt' }, true],
  ['nobody for another last name', 'Vera Weber is away.', vera, false],
  ['nobody for an address as a name', 'Vera Holt is away.', { ...vera, name: 'vera@bank.example' }, false],
])('a mention is found by %s', (_name, words, person, isFound) => {
  expect(findMentionsOf(words, person).length > 0).toBe(isFound)
})
