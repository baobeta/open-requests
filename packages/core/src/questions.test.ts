import { expect, test } from 'vite-plus/test'
import { INVENTED_FIRM_DOMAIN } from './case.ts'
import { markColleague } from './colleagues.ts'
import type { Thread } from './mail.ts'
import { checkQuestions, isListed, listedQuestions, type FoundQuestion } from './questions.ts'

const client = { name: 'Anna', address: 'anna@client.example' }
const manager = markColleague({ name: 'Mia', address: 'mia@firm.example' }, INVENTED_FIRM_DOMAIN)

const thread: Thread = {
  id: 't1',
  emails: [
    {
      id: 'e1',
      sentAt: '2026-11-02T09:00:00Z',
      from: client,
      to: [manager],
      cc: [],
      subject: 'Solar A',
      body: 'Hello Mia,\nwhat is the grid\nconnection cost?',
    },
    {
      id: 'e2',
      sentAt: '2026-11-03T09:00:00Z',
      from: manager,
      to: [client],
      cc: [],
      subject: 'Solar A',
      body: 'Which board meeting is it for?',
    },
  ],
}

const found = (change: Partial<FoundQuestion> = {}): FoundQuestion => ({
  emailId: 'e1',
  quote: 'What is the grid connection cost?',
  status: 'open',
  ...change,
})

test('confirms a quote even when line breaks and capitals differ', () => {
  expect(checkQuestions(thread, [found()])[0]?.needsPersonToCheck).toBe(false)
})

test.each([
  ['words that are not in the email', { quote: 'What is the noise limit?' }],
  ['an empty quote', { quote: '  ' }],
  ['an email that does not exist', { emailId: 'e9' }],
  ['a question from our own firm', { emailId: 'e2', quote: 'Which board meeting is it for?' }],
  ['an unclear status', { status: 'unclear' as const }],
  ['invented words called answered', { quote: 'What is the noise limit?', status: 'answered' as const }],
])('keeps but marks %s', (_name, change) => {
  const checked = checkQuestions(thread, [found(change)])
  expect(checked.filter(isListed)).toHaveLength(1)
  expect(checked[0]?.needsPersonToCheck).toBe(true)
})

const askedInSubject: Thread = {
  ...thread,
  emails: thread.emails.map((email) => ({ ...email, subject: 'Can you send the yield report?', body: 'Thanks' })),
}

test('confirms a question that is only in the subject line', () => {
  const [checked] = checkQuestions(askedInSubject, [found({ quote: 'Can you send the yield report?' })])
  expect(checked?.needsPersonToCheck).toBe(false)
})

test('marks a question credited to an email that only repeats the subject line', () => {
  const startedByFirm: Thread = { ...askedInSubject, emails: askedInSubject.emails.toReversed() }
  const [checked] = checkQuestions(startedByFirm, [found({ quote: 'Can you send the yield report?' })])
  expect(checked?.needsPersonToCheck).toBe(true)
})

test('lists everything except answered questions', () => {
  expect(isListed(found({ status: 'open' }))).toBe(true)
  expect(isListed(found({ status: 'unclear' }))).toBe(true)
  expect(isListed(found({ status: 'answered' }))).toBe(false)
})

test('hides a confirmed answered question', () => {
  expect(listedQuestions(thread, [found({ status: 'answered' })])).toEqual([])
})
