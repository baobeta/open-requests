import { expect, test } from 'vite-plus/test'
import { decideAfterBack, decideHistoryStep } from './backButton.ts'

test('a question that covers the list gets its own step for the back button', () => {
  expect(decideHistoryStep({ isListCovered: true, hasOwnStep: false })).toBe('add-step')
})

test('the next question does not need another step', () => {
  expect(decideHistoryStep({ isListCovered: true, hasOwnStep: true })).toBeNull()
})

test('the step goes away with the question, so back then leaves the page as usual', () => {
  expect(decideHistoryStep({ isListCovered: false, hasOwnStep: true })).toBe('remove-step')
  expect(decideHistoryStep({ isListCovered: false, hasOwnStep: false })).toBeNull()
})

test('back closes the question', () => {
  expect(decideAfterBack({ isListCovered: true, hasOwnStep: false, isRemovedByPage: false })).toBe('close-question')
})

test('back does nothing more when no question covers the list', () => {
  expect(decideAfterBack({ isListCovered: false, hasOwnStep: false, isRemovedByPage: false })).toBeNull()
})

test('forward to the step of a closed question changes nothing', () => {
  expect(decideAfterBack({ isListCovered: false, hasOwnStep: true, isRemovedByPage: false })).toBeNull()
})

test('a question opened while the page removes the last step stays open and gets a new step', () => {
  expect(decideAfterBack({ isListCovered: true, hasOwnStep: false, isRemovedByPage: true })).toBe('add-step')
})
