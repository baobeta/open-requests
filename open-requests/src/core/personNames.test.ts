import { expect, test } from 'vitest'
import { findPeopleWithAddress, isNamedIn } from './personNames.ts'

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
])('finds %s', (_name, words, person) => {
  expect(isNamedIn(words, person, [])).toBe(true)
})

test.each([
  ['nobody', 'Please send it as soon as you can.', vera],
  ['another person with the same first name', 'Please send it to Vera Lind.', vera],
  ['a longer word', 'Please send it to Veranda.', vera],
  ['a last name that is an ordinary word', 'Please send me the price today.', price],
  ['a last name that is an ordinary word with a capital letter', 'Price is what we need. The Price must be final.', price],
  ['a first name that is an ordinary word', 'Mark the plot on the plan, please.', price],
  ['a last name that is a month', 'We need it from January to March.', march],
  ['a one-word name that is an ordinary word', 'Please tell me the day of dispatch. Dispatch takes a week.', dispatch],
  ['a name of two ordinary words', 'Our grid desk is new.', desk],
  ['the first word of an office', 'We need the line to Grid B.', desk],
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
  ['my clerk Nils Weber, nils@notary.example, does it', 'Nils Weber'],
  ['meine Kollegin Vera Holt (nils@notary.example)', 'Vera Holt'],
  ['From: Sanne de Wit <nils@notary.example>', 'Sanne de Wit'],
])('reads the person before an address: %s', (text, name) => {
  expect(findPeopleWithAddress(text)).toEqual([{ name, address: 'nils@notary.example' }])
})

test('does not join an address with a name that stands somewhere else', () => {
  expect(findPeopleWithAddress('Nils Weber knows it. Or write to nils@notary.example')).toEqual([])
})
