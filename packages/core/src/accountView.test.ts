import { expect, test } from 'vite-plus/test'
import { describeSignInRefusal, SIGN_IN_REFUSALS } from './accountView.ts'

test('says in its own words why a sign-in did not work', () => {
  expect(describeSignInRefusal('refused-by-person')).toMatch(/^You refused the access/)
  expect(describeSignInRefusal('not-on-the-list')).toContain('not on the list')
})

test.each(Object.keys(SIGN_IN_REFUSALS))('the code %s fits into an address and has words', (code) => {
  expect(code).toMatch(/^[a-z-]+$/)
  expect(describeSignInRefusal(code)).toMatch(/^[A-Z].*[^.]$/)
})

test.each(['', 'something-else', 'constructor', '__proto__', '<b>refused</b>'])(
  'nothing from the address of the page is shown: "%s"',
  (code) => {
    expect(describeSignInRefusal(code)).toBeNull()
  },
)
