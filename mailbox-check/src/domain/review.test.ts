import { describe, expect, test } from 'vitest'
import { onTimeRequest, settings } from './fixtures'
import { reviewRequest } from './review'
import type { ClientRequest } from './types'

const lateFull: Partial<ClientRequest> = {
  fullAnswer: '2026-11-18',
  fullAnswerCause: 'E',
  proof: 'Calendar',
  consequence: 'Nothing',
}
const nextRequiredField = (over: Partial<ClientRequest>) => reviewRequest(onTimeRequest(over), settings()).nextRequiredField

describe('reviewRequest', () => {
  test('has nothing to do for a complete, punctual request', () => {
    expect(reviewRequest(onTimeRequest(), settings())).toEqual({ nextRequiredField: null, nonBlockingNotes: [] })
  })
  test('has nothing to do for a complete late request', () => {
    expect(nextRequiredField(lateFull)).toBeNull()
  })
  test.each<[string, Partial<ClientRequest>, string]>([
    ['no date received', { received: '' }, 'Add the date it arrived'],
    ['reply before request', { firstReply: '2026-10-01' }, 'A reply is dated before the request'],
    ['full answer without first reply', { firstReply: '' }, 'Add the first reply date'],
    ['full answer before first reply', { firstReply: '2026-10-07', fullAnswer: '2026-10-06' }, 'The full answer is dated before the first reply'],
    ['date after the check', { fullAnswer: '2027-01-05' }, 'A date is later than the check date'],
    ['late first reply without cause', { firstReply: '2026-10-09' }, 'Choose why the first reply was late'],
    ['late full answer without cause', { ...lateFull, fullAnswerCause: '' }, 'Choose why the full answer was late'],
    ['no proof', { ...lateFull, proof: ' ' }, 'Add proof of the cause'],
    ['D without the date asked', { ...lateFull, fullAnswerCause: 'D1' }, 'Add the date you asked for the input'],
    ['late without consequence', { ...lateFull, consequence: '' }, 'Choose what happened next'],
    ['incomplete file not answered', { incompleteFile: '' }, 'Say if it asked you to fix something already sent'],
    ['incomplete file without consequence', { incompleteFile: 'Yes' }, 'Choose what happened next'],
  ])('%s', (_name, over, message) => {
    expect(nextRequiredField(over)).toBe(message)
  })

  test('questions cause D when she asked for the input late', () => {
    const nonBlockingNotes = reviewRequest(onTimeRequest({ ...lateFull, fullAnswerCause: 'D1', inputAsked: '2026-10-20' }), settings()).nonBlockingNotes
    expect(nonBlockingNotes).toEqual(['You asked for the input late. Did an earlier step fail first?'])
  })
  test('notes a request outside the 30 to 90 day period', () => {
    const r = onTimeRequest({ received: '2026-12-10', firstReply: '2026-12-11', needed: '2026-12-20', fullAnswer: '2026-12-15' })
    expect(reviewRequest(r, settings()).nonBlockingNotes).toEqual(['It arrived outside the 30 to 90 day period'])
  })
  test('notes a missing date to judge the full answer', () => {
    expect(reviewRequest(onTimeRequest({ needed: '' }), settings()).nonBlockingNotes).toEqual(['No date to judge the full answer'])
  })
})
