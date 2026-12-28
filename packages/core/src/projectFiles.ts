import { UNSORTED } from './list.ts'
import { wordsIn } from './words.ts'

export type ProjectFile = { id: string; project: string; title: string; updatedAt: string; text: string }

export type Contact = { project: string; name: string; address: string; provides: string }

const MOST_FILES_SHOWN = 5
const SHORTEST_PART_OF_A_WORD = 4
const POINTS_FOR_WHOLE_WORD = 2
const POINTS_FOR_PART_OF_WORD = 1
const TITLE_COUNTS_TIMES = 2

const belongsTo =
  (projectName: string) =>
  ({ project }: { project: string }): boolean =>
    project === projectName && project !== UNSORTED

export const filesOf = (files: ProjectFile[], project: string): ProjectFile[] => files.filter(belongsTo(project))

export const contactsOf = (contacts: Contact[], project: string): Contact[] => contacts.filter(belongsTo(project))

const wordsWithoutAccents = (text: string): string[] =>
  wordsIn(text).map((word) => word.normalize('NFD').replace(/\p{M}/gu, ''))

const isPartOf = (part: string, word: string): boolean =>
  part.length >= SHORTEST_PART_OF_A_WORD && word.includes(part)

const pointsForWord = (searched: string, words: string[]): number => {
  if (words.includes(searched)) return POINTS_FOR_WHOLE_WORD
  const hasPart = words.some((word) => isPartOf(searched, word) || isPartOf(word, searched))
  return hasPart ? POINTS_FOR_PART_OF_WORD : 0
}

const pointsForFile = (searched: string, { title, text }: ProjectFile): number =>
  TITLE_COUNTS_TIMES * pointsForWord(searched, wordsWithoutAccents(title)) +
  pointsForWord(searched, wordsWithoutAccents(text))

export const searchProjectFiles = (files: ProjectFile[], project: string, words: string): ProjectFile[] => {
  const projectFiles = filesOf(files, project)
  const pointsPerWord = [...new Set(wordsWithoutAccents(words))].map((searched) => {
    const points = projectFiles.map((file) => pointsForFile(searched, file))
    const matchCount = points.filter((filePoints) => filePoints > 0).length
    return points.map((filePoints) => (matchCount === 0 ? 0 : filePoints / matchCount))
  })
  return projectFiles
    .map((file, index) => ({
      file,
      points: pointsPerWord.reduce((sum, points) => sum + (points[index] ?? 0), 0),
    }))
    .filter(({ points }) => points > 0)
    .toSorted(
      (first, second) => second.points - first.points || second.file.updatedAt.localeCompare(first.file.updatedAt),
    )
    .slice(0, MOST_FILES_SHOWN)
    .map(({ file }) => file)
}
