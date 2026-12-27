const MONTH_NAMES = [
  'january jan januar januari janvier enero stycznia',
  'february feb februar februari février fevrier febrero lutego',
  'march mar märz mrz maart mars marzo marca',
  'april apr avril abril kwietnia',
  'may mai mei mayo maja',
  'june jun juni juin junio czerwca',
  'july jul juli juillet julio lipca',
  'august aug augustus août aout agosto sierpnia',
  'september sep sept septembre septiembre września',
  'october oct oktober okt octobre octubre października',
  'november nov novembre noviembre listopada',
  'december dec dezember dez décembre decembre diciembre grudnia',
].map((names) => names.split(' '))

const NUMBERS_BY_WORD: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12,
  zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90,
  hundred: 100, hundert: 100, thousand: 1000, tausend: 1000, million: 1_000_000, billion: 1_000_000_000,
}

const MULTIPLIERS_BY_WORD: Record<string, number> = {
  hundred: 100, hundert: 100,
  thousand: 1000, tausend: 1000, tsd: 1000, duizend: 1000, mille: 1000, mil: 1000, tys: 1000,
  million: 1_000_000, millions: 1_000_000, millionen: 1_000_000, mio: 1_000_000, mn: 1_000_000, mln: 1_000_000,
  miljoen: 1_000_000, millón: 1_000_000, millones: 1_000_000,
  billion: 1_000_000_000, bn: 1_000_000_000, milliarde: 1_000_000_000, milliarden: 1_000_000_000,
  mrd: 1_000_000_000, miljard: 1_000_000_000, milliard: 1_000_000_000, milliards: 1_000_000_000, mld: 1_000_000_000,
}

const anyOf = (words: string[]): string => words.toSorted((first, second) => second.length - first.length).join('|')

export const ANY_MONTH = anyOf(MONTH_NAMES.flat())
export const ANY_NUMBER_WORD = anyOf(Object.keys(NUMBERS_BY_WORD))
export const ANY_MULTIPLIER = anyOf(Object.keys(MULTIPLIERS_BY_WORD))

export const monthNumber = (name: string): number =>
  MONTH_NAMES.findIndex((names) => names.includes(name.toLowerCase())) + 1

export const numberOfWord = (word: string): number => NUMBERS_BY_WORD[word.toLowerCase()] ?? Number.NaN

export const multiplierOfWord = (word: string): number => MULTIPLIERS_BY_WORD[word.toLowerCase()] ?? Number.NaN
