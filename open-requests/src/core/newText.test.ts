import { expect, test } from 'vitest'
import { textWrittenAfter } from './newText.ts'

const QUESTION = 'Hi Mia,\nshould we take option A or option B for the substation, and when is the visit?\nAnna'

test.each([
  ['with > marks', 'I will check.\n\nOn 2 November, Anna Roth wrote:\n> Hi Mia,\n> should we take option A or option B for the substation, and when is the visit?\n> Anna'],
  ['with > marks and new line breaks', 'I will check.\n> should we take option A or option B\n> for the substation, and when is the visit?'],
  ['with several > marks', 'I will check.\n> > should we take option A or option B for the substation, and when is the visit?'],
  ['without any marks', `I will check.\n\nFrom: Anna Roth\nSent: 2 November\n\n${QUESTION}`],
])('leaves out the old email repeated %s', (_name, body) => {
  const written = textWrittenAfter([QUESTION], body)
  expect(written).toContain('I will check.')
  expect(written).not.toContain('visit')
})

test('keeps a short answer that uses words from the question', () => {
  expect(textWrittenAfter([QUESTION], 'Option B')).toBe('Option B')
})

test('keeps answers written between the lines of the old email', () => {
  const body = '> should we take option A or option B for the substation, and when is the visit?\nOption B, on 18 November.'
  expect(textWrittenAfter([QUESTION], body)).toBe('Option B, on 18 November.')
})
