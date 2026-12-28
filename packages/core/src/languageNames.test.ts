import { expect, test } from 'vite-plus/test'
import { findNamedLanguages } from './languageNames.ts'

test.each([
  ['english', 'Please answer in English.'],
  ['english', 'Bitte antworten Sie auf Englisch.'],
  ['english', 'Eine Antwort in englischer Sprache wäre gut.'],
  ['english', 'Pouvez-vous répondre en anglais ?'],
  ['english', '¿Puede responder en inglés?'],
  ['english', 'Puede responder en ingles?'],
  ['english', 'Kunt u in het Engels antwoorden?'],
  ['english', 'Zij is Engelstalig.'],
  ['english', 'Proszę odpowiedzieć po angielsku.'],
  ['german', 'Please answer in German.'],
  ['german', 'Bitte auf Deutsch.'],
  ['german', 'En allemand, s’il vous plaît.'],
  ['german', 'En alemán, por favor.'],
  ['german', 'Graag in het Duits.'],
  ['german', 'Najlepiej po niemiecku.'],
  ['french', 'Please answer in French.'],
  ['french', 'Bitte auf Französisch.'],
  ['french', 'En français, s’il vous plaît.'],
  ['french', 'En francés, por favor.'],
  ['french', 'Graag in het Frans.'],
  ['french', 'Najlepiej po francusku.'],
  ['spanish', 'Please answer in Spanish.'],
  ['spanish', 'Bitte auf Spanisch.'],
  ['spanish', 'En espagnol, s’il vous plaît.'],
  ['spanish', 'En español, por favor.'],
  ['spanish', 'Mejor en castellano.'],
  ['spanish', 'Graag in het Spaans.'],
  ['spanish', 'Najlepiej po hiszpańsku.'],
  ['dutch', 'Please answer in Dutch.'],
  ['dutch', 'Bitte auf Niederländisch.'],
  ['dutch', 'En néerlandais, s’il vous plaît.'],
  ['dutch', 'En neerlandés, por favor.'],
  ['dutch', 'Graag in het Nederlands.'],
  ['dutch', 'Najlepiej po niderlandzku.'],
  ['dutch', 'Najlepiej po holendersku.'],
  ['polish', 'Please answer in Polish.'],
  ['polish', 'Bitte auf Polnisch.'],
  ['polish', 'En polonais, s’il vous plaît.'],
  ['polish', 'En polaco, por favor.'],
  ['polish', 'Graag in het Pools.'],
  ['polish', 'Najlepiej po polsku.'],
])('%s is named in: %s', (language, text) => {
  expect(findNamedLanguages(text)).toEqual([language])
})

test('every named language is found, and only once', () => {
  expect(
    findNamedLanguages('Kunt u in het Engels antwoorden? Mijn collega leest geen Nederlands, maar goed Engels.'),
  ).toEqual(['english', 'dutch'])
})

test.each([
  '',
  'The plant in Germany',
  'Das Werk in Deutschland',
  'La planta de Alemania',
  'Zakład w Niemczech, w Anglii i Polska',
  'England, France, Poland',
])('no language is named in "%s"', (text) => {
  expect(findNamedLanguages(text)).toEqual([])
})
