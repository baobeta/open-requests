import type { Thread } from './mail.ts'
import { listedQuestions, type FoundQuestion, type ThreadResult } from './questions.ts'

export type Project = { name: string; otherNames: string[] }

export type ListItem = {
  project: string
  askedBy: string
  quote: string
  daysWaiting: number
  needsPersonToCheck: boolean
}

export type OpenList = { items: ListItem[]; notChecked: { subject: string; reason: string }[] }

export const UNSORTED = 'Unsorted'

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000

const asWholeWords = (text: string): string =>
  ` ${(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')} `

export const matchProject = ({ emails }: Thread, projects: Project[]): string => {
  const text = asWholeWords(emails.map(({ subject, body }) => `${subject}\n${body}`).join('\n'))
  const matches = projects.filter(({ name, otherNames }) =>
    [name, ...otherNames].some((knownName) => text.includes(asWholeWords(knownName))),
  )
  const [onlyMatch, ...otherMatches] = matches
  return onlyMatch && otherMatches.length === 0 ? onlyMatch.name : UNSORTED
}

const listThread = (thread: Thread, found: FoundQuestion[], projects: Project[], now: Date): ListItem[] =>
  listedQuestions(thread, found).map(({ emailId, quote, needsPersonToCheck }) => {
    const email = thread.emails.find(({ id }) => id === emailId)
    return {
      project: matchProject(thread, projects),
      askedBy: email?.from.name ?? 'Unknown sender',
      quote,
      daysWaiting: email ? Math.floor((now.getTime() - Date.parse(email.sentAt)) / MILLISECONDS_PER_DAY) : 0,
      needsPersonToCheck,
    }
  })

const byProjectThenLongestWait = (first: ListItem, second: ListItem): number =>
  first.project.localeCompare(second.project) || second.daysWaiting - first.daysWaiting

export const buildList = (results: ThreadResult[], projects: Project[], now: Date): OpenList => ({
  items: results
    .flatMap(({ thread, answer }) =>
      answer.outcome === 'checked' ? listThread(thread, answer.found, projects, now) : [],
    )
    .toSorted(byProjectThenLongestWait),
  notChecked: results.flatMap(({ thread, answer }) =>
    answer.outcome === 'failed'
      ? [{ subject: thread.emails[0]?.subject ?? thread.id, reason: answer.reason }]
      : [],
  ),
})
