import { expect, test } from 'vite-plus/test'
import { checkQuestions } from '@open-requests/core/questions'
import { practiceCases } from './practice.ts'
import { prepareAnswer } from './prepared.ts'

const prepared = practiceCases.map(({ thread, expected }) => ({ thread, expected, answer: prepareAnswer(thread.id) }))

const questions = prepared.flatMap(({ thread, answer }) =>
  answer.outcome === 'checked' ? checkQuestions(thread, answer.found) : [],
)

test('returns the expected answers for all but three practice threads', () => {
  const changed = prepared.filter(
    ({ expected, answer }) => JSON.stringify(answer) !== JSON.stringify({ outcome: 'checked', found: expected }),
  )
  expect(changed).toHaveLength(3)
})

test('shows one unclear question, one that cannot be confirmed and one thread that fails', () => {
  expect(questions.filter(({ status, isConfirmed }) => status === 'unclear' && isConfirmed)).toHaveLength(1)
  expect(questions.filter(({ isConfirmed }) => !isConfirmed)).toHaveLength(1)
  expect(prepared.filter(({ answer }) => answer.outcome === 'failed')).toHaveLength(1)
})

test('does not pretend to have checked an email it has no answer for', () => {
  expect(prepareAnswer('unknown')).toEqual({ outcome: 'failed', reason: 'There is no prepared answer for this email' })
})
