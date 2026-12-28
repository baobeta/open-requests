import { expect, test } from 'vite-plus/test'
import { UNSORTED } from './list.ts'
import { contactsOf, filesOf, searchProjectFiles, type ProjectFile } from './projectFiles.ts'

const makeFile = (id: string, title: string, text: string, change: Partial<ProjectFile> = {}): ProjectFile => ({
  id,
  project: 'Solar A',
  title,
  updatedAt: '2026-11-01',
  text,
  ...change,
})

const costs = makeFile('costs', 'Grid connection cost', 'The connection costs 163,000 euros.')
const minutes = makeFile('minutes', 'Meeting note', 'The grid was discussed. The fence is green.')
const noise = makeFile('noise', 'Étude de bruit', 'Lärmgutachten für die Anlage')
const otherProject = makeFile('other', 'Grid connection cost', 'Grid connection cost', { project: 'Wind B' })
const files = [minutes, otherProject, noise, costs]

const search = (words: string, project = 'Solar A', searched = files): string[] =>
  searchProjectFiles(searched, project, words).map(({ id }) => id)

test('shows the best match first', () => {
  expect(search('cost of the grid connection')).toEqual(['costs', 'minutes'])
})

test('never shows a file of another project', () => {
  expect(search('grid connection cost', 'Wind B')).toEqual(['other'])
  expect(search('grid', 'Solar')).toEqual([])
})

test.each(['étude', 'ETUDE', 'larmgutachten', 'Lärmgutachten', 'e\u0301tude'])(
  'finds words with accents: %s',
  (words) => {
    expect(search(words)).toEqual(['noise'])
  },
)

test('finds a part of a long word, but not of a short one', () => {
  expect(search('gutachten')).toEqual(['noise'])
  expect(search('connections')).toEqual(['costs'])
  expect(search('gut')).toEqual([])
})

test('shows at most five files, the newest first when they match equally well', () => {
  const many = Array.from({ length: 7 }, (_, index) =>
    makeFile(`file-${index}`, 'Fence', 'Fence', { updatedAt: `2026-11-0${index + 1}` }),
  )
  expect(search('fence', 'Solar A', many)).toEqual(['file-6', 'file-5', 'file-4', 'file-3', 'file-2'])
})

test('a rare word counts more than a word that is in every file', () => {
  const first = makeFile('first', 'Note', 'the the plan')
  const second = makeFile('second', 'The note', 'the plan')
  const third = makeFile('third', 'Note', 'inverter of the plan')
  expect(search('the inverter', 'Solar A', [first, second, third])[0]).toBe('third')
})

test.each(['', '  ', '?!', 'biogas'])('finds nothing for "%s"', (words) => {
  expect(search(words)).toEqual([])
})

test('a request without a known project has no files and no contacts', () => {
  const unsortedFile = makeFile('lost', 'Fence', 'Fence', { project: UNSORTED })
  const contact = { project: UNSORTED, name: 'Eva', address: 'eva@other.example', provides: 'Plans' }
  expect(search('fence', UNSORTED, [unsortedFile])).toEqual([])
  expect(filesOf([unsortedFile], UNSORTED)).toEqual([])
  expect(contactsOf([contact], UNSORTED)).toEqual([])
})
