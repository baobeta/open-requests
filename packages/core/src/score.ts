import type { Case, ExpectedQuestion, Kind } from './case.ts'
import { listedQuestions, type FinderAnswer, type FoundQuestion, type ThreadResult } from './questions.ts'
import { wordsIn } from './words.ts'

export type ScoredQuestion = { caseId: string; kind: Kind; quote: string }

export type Score = {
  open: number
  caught: number
  listed: number
  misses: ScoredQuestion[]
  falseAlarms: ScoredQuestion[]
  failed: { caseId: string; reason: string }[]
}

export const MINIMUM_CAUGHT = 0.95
export const MAXIMUM_FALSE_ALARMS = 0.2
export const KINDS_WITHOUT_ANY_MISS: readonly Kind[] = ['copied', 'buried']

const SAME_QUESTION_SIMILARITY = 0.5

const uniqueWords = (text: string): Set<string> => new Set(wordsIn(text))

export const sharedWordRatio = (first: string, second: string): number => {
  const firstWords = uniqueWords(first)
  const secondWords = uniqueWords(second)
  if (firstWords.size + secondWords.size === 0) return 0
  const shared = [...firstWords].filter((word) => secondWords.has(word)).length
  return (2 * shared) / (firstWords.size + secondWords.size)
}

type Pair = { expected: ExpectedQuestion; listed: FoundQuestion }

const pairMostSimilarFirst = (expected: ExpectedQuestion[], listed: FoundQuestion[]): Pair[] =>
  expected
    .flatMap((wanted) =>
      listed
        .filter(({ emailId }) => emailId === wanted.emailId)
        .map((found) => ({ expected: wanted, listed: found, similarity: sharedWordRatio(wanted.quote, found.quote) })),
    )
    .filter(({ similarity }) => similarity >= SAME_QUESTION_SIMILARITY)
    .toSorted((first, second) => second.similarity - first.similarity)
    .reduce<Pair[]>((pairs, candidate) => {
      const isTaken = pairs.some((pair) => pair.expected === candidate.expected || pair.listed === candidate.listed)
      return isTaken ? pairs : [...pairs, candidate]
    }, [])

const NOTHING_SCORED: Score = { open: 0, caught: 0, listed: 0, misses: [], falseAlarms: [], failed: [] }

const scoreCase = ({ id: caseId, kind, thread, expected }: Case, answer: FinderAnswer): Score => {
  const open = expected.filter(({ status }) => status === 'open')
  if (answer.outcome === 'failed') {
    return { ...NOTHING_SCORED, open: open.length, failed: [{ caseId, reason: answer.reason }] }
  }
  const listed = listedQuestions(thread, answer.found)
  const caught = pairMostSimilarFirst(expected, listed).filter((pair) => pair.expected.status === 'open')
  const describe = ({ quote }: { quote: string }): ScoredQuestion => ({ caseId, kind, quote })
  return {
    open: open.length,
    caught: caught.length,
    listed: listed.length,
    misses: open.filter((wanted) => !caught.some((pair) => pair.expected === wanted)).map(describe),
    falseAlarms: listed.filter((found) => !caught.some((pair) => pair.listed === found)).map(describe),
    failed: [],
  }
}

const addScores = (first: Score, second: Score): Score => ({
  open: first.open + second.open,
  caught: first.caught + second.caught,
  listed: first.listed + second.listed,
  misses: [...first.misses, ...second.misses],
  falseAlarms: [...first.falseAlarms, ...second.falseAlarms],
  failed: [...first.failed, ...second.failed],
})

export const scoreCases = (cases: Case[], results: ThreadResult[]): Score => {
  const answers = new Map(results.map(({ thread, answer }) => [thread.id, answer]))
  return cases
    .map((item) => scoreCase(item, answers.get(item.thread.id) ?? { outcome: 'failed', reason: 'no result' }))
    .reduce(addScores, NOTHING_SCORED)
}

export const reasonsGateFails = ({ open, caught, listed, misses, falseAlarms, failed }: Score): string[] => {
  const missedInStrictKind = misses.some(({ kind }) => KINDS_WITHOUT_ANY_MISS.includes(kind))
  return [
    ...(open === 0 ? ['there was nothing to find'] : []),
    ...(open > 0 && caught / open < MINIMUM_CAUGHT
      ? [`fewer than ${100 * MINIMUM_CAUGHT}% of open questions caught`]
      : []),
    ...(listed > 0 && falseAlarms.length / listed >= MAXIMUM_FALSE_ALARMS
      ? [`${100 * MAXIMUM_FALSE_ALARMS}% or more of the list is false alarms`]
      : []),
    ...(missedInStrictKind ? ['a question was missed in copied or buried mail'] : []),
    ...(failed.length > 0 ? [`${failed.length} threads could not be checked`] : []),
  ]
}
