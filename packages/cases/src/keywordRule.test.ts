import { expect, test } from 'vite-plus/test'
import type { NextStep } from '@open-requests/core/draft'
import { buildList } from '@open-requests/core/list'
import { searchProjectFiles } from '@open-requests/core/projectFiles'
import { ignoringSpacesAndCapitals } from '@open-requests/core/questions'
import { wordsIn } from '@open-requests/core/words'
import { agentCases } from './agentCases.ts'
import { demoProjects, demoToday } from './demo.ts'
import { practiceCases } from './practice.ts'
import { projectFiles } from './projectFiles.ts'

const MOST_STEPS_A_KEYWORD_RULE_MAY_GUESS = 0.8
const LETTERS_THAT_TELL_WORDS_APART = 4

type Keywords = { person: string[]; ask: string[] }

const decidingAndMissing: Keywords = {
  person: ['management must', 'must decide', 'must choose'],
  ask: ['have not received', 'do not have', 'not in our folder', 'no answer', 'must get it from', 'we do not know'],
}

const everythingUndecided: Keywords = {
  person: [...decidingAndMissing.person, 'management', 'decide', 'decision', 'liability', 'nobody', 'no amount'],
  ask: [...decidingAndMissing.ask, 'missing', 'did not name', 'not received', 'no date', 'has not', 'waiting for'],
}

const { items } = buildList(
  practiceCases.map(({ thread, expected }) => ({ thread, answer: { outcome: 'checked', found: expected } })),
  demoProjects,
  demoToday,
)

const stemsIn = (text: string): string[] =>
  wordsIn(text)
    .filter((word) => word.length >= LETTERS_THAT_TELL_WORDS_APART)
    .map((word) => word.slice(0, LETTERS_THAT_TELL_WORDS_APART))

const countSharedStems = (text: string, question: string, project: string): number => {
  const projectStems = stemsIn(project)
  const tellingStems = new Set(stemsIn(question).filter((stem) => !projectStems.includes(stem)))
  return new Set(stemsIn(text).filter((stem) => tellingStems.has(stem))).size
}

const findMaterial = (requestId: string) => {
  const request = items.find(({ id }) => id === requestId)
  const { quote = '', project = '' } = request ?? {}
  const files = searchProjectFiles(projectFiles, project, quote)
  const lines = files.flatMap(({ text }) => text.split('\n'))
  const [bestLine = ''] = lines.toSorted(
    (first, second) => countSharedStems(second, quote, project) - countSharedStems(first, quote, project),
  )
  return { 'the best line': bestLine, 'the best file': files[0]?.text ?? '' }
}

const guessStep = (text: string, { person, ask }: Keywords): NextStep => {
  const readable = ignoringSpacesAndCapitals(text)
  if (person.some((words) => readable.includes(words))) return 'person'
  return ask.some((words) => readable.includes(words)) ? 'ask' : 'reply'
}

test.each(
  (['the best line', 'the best file'] as const).flatMap((place) => [
    { place, name: 'words for deciding and missing', keywords: decidingAndMissing },
    { place, name: 'every word that sounds undecided', keywords: everythingUndecided },
  ]),
)('$name in $place do not give the next step away', ({ place, keywords }) => {
  const rightGuesses = agentCases.filter(
    ({ requestId, expectedNextStep }) => guessStep(findMaterial(requestId)[place], keywords) === expectedNextStep,
  )
  expect(rightGuesses.length / agentCases.length).toBeLessThan(MOST_STEPS_A_KEYWORD_RULE_MAY_GUESS)
})
