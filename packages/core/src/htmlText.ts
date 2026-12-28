const COMMENT_START = '<!--'
const COMMENT_END = '-->'
const TAG = /(<[^<>]*>)/
const TAG_NAME = /^<(\/?)([a-z][a-z0-9]*)/i
const SPACES = /\s+/g
const SPACES_AROUND_LINE_END = / ?\n ?/g
const SEVERAL_EMPTY_LINES = /\n{3,}/g
const CHARACTER_NAME = /&(?:#(\d{1,8})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi
const HIGHEST_CHARACTER_NUMBER = 0x10ffff

const HIDDEN_ELEMENTS = new Set(['style', 'script', 'title', 'blockquote'])
const CELLS = new Set(['td', 'th'])
const ELEMENTS_ON_THEIR_OWN_LINE = new Set(
  'address article aside br dd div dl dt footer form h1 h2 h3 h4 h5 h6 header hr li main ol p pre section table tr ul'.split(
    ' ',
  ),
)

const NAMED_CHARACTERS: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  shy: '',
  zwnj: '',
  zwj: '',
  euro: '€',
  pound: '£',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  sect: '§',
  middot: '·',
  bull: '•',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  laquo: '«',
  raquo: '»',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
  agrave: 'à',
  aacute: 'á',
  acirc: 'â',
  ccedil: 'ç',
  egrave: 'è',
  eacute: 'é',
  ecirc: 'ê',
  euml: 'ë',
  iacute: 'í',
  icirc: 'î',
  iuml: 'ï',
  ntilde: 'ñ',
  oacute: 'ó',
  ocirc: 'ô',
  uacute: 'ú',
  ugrave: 'ù',
  ucirc: 'û',
  Eacute: 'É',
  iquest: '¿',
  iexcl: '¡',
}

const withoutComments = (html: string): string => {
  const [start = '', ...rest] = html.split(COMMENT_START)
  const textsAfterComments = rest.map((part) => {
    const end = part.indexOf(COMMENT_END)
    return end < 0 ? '' : part.slice(end + COMMENT_END.length)
  })
  return [start, ...textsAfterComments].join('')
}

const characterWithNumber = (number: number, original: string): string =>
  number > 0 && number <= HIGHEST_CHARACTER_NUMBER ? String.fromCodePoint(number) : original

const readCharacterNames = (text: string): string =>
  text.replace(CHARACTER_NAME, (original: string, decimal?: string, hexadecimal?: string, name?: string) => {
    if (decimal !== undefined) return characterWithNumber(Number(decimal), original)
    if (hexadecimal !== undefined) return characterWithNumber(Number.parseInt(hexadecimal, 16), original)
    return NAMED_CHARACTERS[name ?? ''] ?? original
  })

const spaceForElement = (name: string): string => {
  if (ELEMENTS_ON_THEIR_OWN_LINE.has(name)) return '\n'
  return CELLS.has(name) ? ' ' : ''
}

const readVisiblePieces = (html: string): string[] => {
  const pieces: string[] = []
  let hiddenDepth = 0
  for (const piece of html.split(TAG)) {
    const [tag, slash, tagName = ''] = TAG_NAME.exec(piece) ?? []
    const name = tagName.toLowerCase()
    if (HIDDEN_ELEMENTS.has(name)) hiddenDepth = Math.max(0, hiddenDepth + (slash ? -1 : 1))
    else if (hiddenDepth === 0)
      pieces.push(tag ? spaceForElement(name) : readCharacterNames(piece.replace(SPACES, ' ')))
  }
  return pieces
}

export const readHtml = (html: string): string =>
  readVisiblePieces(withoutComments(html))
    .join('')
    .replace(/ {2,}/g, ' ')
    .replace(SPACES_AROUND_LINE_END, '\n')
    .replace(SEVERAL_EMPTY_LINES, '\n\n')
    .trim()
