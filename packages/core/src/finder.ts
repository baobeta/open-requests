export type FinderChoice = { kind: 'prepared' } | { kind: 'rules' } | { kind: 'claude'; model: string }

export type UnknownFinder = { kind: 'unknown'; name: string }

export type FinderDescription = { name: string; note: string }

const CLAUDE_MODEL_START = 'claude-'

export const readFinderChoice = (name: string): FinderChoice | UnknownFinder => {
  if (name === 'prepared' || name === 'rules') return { kind: name }
  return name.startsWith(CLAUDE_MODEL_START) ? { kind: 'claude', model: name } : { kind: 'unknown', name }
}

export const describeUnknownFinder = ({ name }: UnknownFinder): string =>
  `Unknown finder: ${name}. Use prepared, rules or the name of a Claude model`

const PREPARED_ANSWERS: FinderDescription = {
  name: 'Prepared answers',
  note: 'Invented example. The questions are a fixed list.',
}

export const describeSource = ({ name, note }: FinderDescription, hasReplies: boolean): string =>
  name === PREPARED_ANSWERS.name && hasReplies
    ? 'Invented example. The questions are a fixed list, the replies were written by AI.'
    : note

export const describeFinder = (choice: FinderChoice): FinderDescription => {
  switch (choice.kind) {
    case 'prepared':
      return PREPARED_ANSWERS
    case 'rules':
      return {
        name: 'Word rules',
        note: 'They only notice question marks and treat any later reply as an answer, so they miss many questions.',
      }
    case 'claude':
      return { name: `Claude (${choice.model})`, note: 'AI can miss a question or misread a reply.' }
  }
}
