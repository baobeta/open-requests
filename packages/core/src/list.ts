import type { Thread } from './mail.ts'
import { ignoringSpacesAndCapitals, listedQuestions, type FoundQuestion, type ThreadResult } from './questions.ts'
import { containsWords } from './words.ts'

export type Project = { name: string; otherNames: string[] }

export type ListItem = {
  id: string
  threadId: string
  emailId: string
  project: string
  askedBy: string
  quote: string
  daysWaiting: number
  needsPersonToCheck: boolean
  isConfirmed: boolean
}

export type UncheckedThread = { id: string; threadId: string; subject: string; reason: string }

export type OpenList = { items: ListItem[]; notChecked: UncheckedThread[] }

export type ListEntry = ListItem | UncheckedThread

export const isQuestion = (entry: ListEntry): entry is ListItem => 'quote' in entry

export const entriesOf = ({ items, notChecked }: OpenList): ListEntry[] => [...items, ...notChecked]

export const UNSORTED = 'Unsorted'

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000

export const matchProject = ({ emails }: Thread, projects: Project[]): string => {
  const text = emails.map(({ subject, body }) => `${subject}\n${body}`).join('\n')
  const matches = projects.filter(({ name, otherNames }) =>
    [name, ...otherNames].some((knownName) => containsWords(text, knownName)),
  )
  const [onlyMatch, ...otherMatches] = matches
  return onlyMatch && otherMatches.length === 0 ? onlyMatch.name : UNSORTED
}

const identifyQuestion = (emailId: string, quote: string): string => `${emailId} ${ignoringSpacesAndCapitals(quote)}`

const identifyUnread = ({ id, emails }: Thread): string => `conversation ${id} ${emails.at(-1)?.id ?? ''}`

const withoutRepeats = (items: ListItem[]): ListItem[] =>
  items.filter(({ id }, index) => items.findIndex((item) => item.id === id) === index)

const listThread = (thread: Thread, found: FoundQuestion[], projects: Project[], now: Date): ListItem[] =>
  listedQuestions(thread, found).map(({ emailId, quote, needsPersonToCheck, isConfirmed }) => {
    const email = thread.emails.find(({ id }) => id === emailId)
    return {
      id: identifyQuestion(emailId, quote),
      threadId: thread.id,
      emailId,
      project: matchProject(thread, projects),
      askedBy: email?.from.name ?? 'Unknown sender',
      quote,
      daysWaiting: email ? Math.floor((now.getTime() - Date.parse(email.sentAt)) / MILLISECONDS_PER_DAY) : 0,
      needsPersonToCheck,
      isConfirmed,
    }
  })

const byProjectThenLongestWait = (first: ListItem, second: ListItem): number =>
  first.project.localeCompare(second.project, 'en', { numeric: true }) || second.daysWaiting - first.daysWaiting

export const buildList = (results: ThreadResult[], projects: Project[], now: Date): OpenList => ({
  items: results
    .flatMap(({ thread, answer }) =>
      answer.outcome === 'checked' ? withoutRepeats(listThread(thread, answer.found, projects, now)) : [],
    )
    .toSorted(byProjectThenLongestWait),
  notChecked: results.flatMap(({ thread, answer }) =>
    answer.outcome === 'failed'
      ? [
          {
            id: identifyUnread(thread),
            threadId: thread.id,
            subject: thread.emails[0]?.subject ?? thread.id,
            reason: answer.reason,
          },
        ]
      : [],
  ),
})
